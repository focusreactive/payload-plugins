import { GuardError, principalOf } from "@focus-reactive/payload-plugin-guard";
import type { Gate, Guard, HookArgs } from "@focus-reactive/payload-plugin-guard";
import { Forbidden, getDefaultValue } from "payload";
import type { CollectionSlug, FieldHook, GlobalSlug, PayloadRequest } from "payload";
import { CONFIG_KEY } from "../config.js";
import type { JsonFormClientConfig, JsonFormServer } from "../config.js";
import { follows, reconcile } from "../library/reconcileSection.js";
import { changesOnlyContent } from "./form.js";
import { sanitizeRichText } from "./sanitize.js";
import { isShaped, shaped } from "./shaped.js";
import { flatten, uploadUrls } from "./typedJson.js";

type Args = HookArgs<FieldHook>;
type Library = NonNullable<JsonFormClientConfig["library"]>;

const clientConfig = (req: PayloadRequest) =>
  req.payload.config.admin?.custom?.[CONFIG_KEY] as JsonFormClientConfig | undefined;

// A url can hold a stray `%`, which `decodeURIComponent` throws on.
const fileOf = (url: string) => {
  const name = url.split("/").pop()?.split("?")[0] ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

const resolver = async (urls: string[], { req, caller }: Args) => {
  const collection = clientConfig(req)?.uploads;
  if (!collection || urls.length === 0) return undefined;

  const names = [...new Set(urls.map(fileOf).filter(Boolean))];
  if (names.length === 0) return undefined;

  const { docs } = await caller.find({
    collection: collection as CollectionSlug,
    depth: 0,
    limit: names.length,
    pagination: false,
    where: { filename: { in: names } },
  });

  const byName = new Map(docs.map((doc) => [(doc as { filename?: string }).filename, doc]));
  return (url: string) => byName.get(fileOf(url)) ?? url;
};

const libraryDocument = ({ req, caller, overrideAccess }: Args, slug: GlobalSlug) => {
  if (!overrideAccess) return caller.findGlobal({ slug, depth: 0 });
  // security-allow local-api: only for a document read that itself has access off (a trusted Local API call), so the library it follows is read with the same rights
  return req.payload.findGlobal({ slug, depth: 0, req, overrideAccess: true });
};

const readLibrary = async (args: Args, at: Library) => {
  try {
    const doc = await libraryDocument(args, at.global as GlobalSlug);
    return (doc as Record<string, unknown> | null)?.[at.field] ?? null;
  } catch (error) {
    if (error instanceof Forbidden) return undefined;
    throw error;
  }
};

const libraries = new WeakMap<PayloadRequest, Map<boolean, Promise<unknown>>>();

// `undefined` when the reader may not read the library: the document keeps the copy it holds.
const library = (args: Args): Promise<unknown> => {
  const at = clientConfig(args.req)?.library;
  if (!at) return Promise.resolve(null);
  const trusted = Boolean(args.overrideAccess);
  const held = libraries.get(args.req) ?? new Map<boolean, Promise<unknown>>();
  libraries.set(args.req, held);
  if (!held.has(trusted)) held.set(trusted, readLibrary(args, at));
  return held.get(trusted) as Promise<unknown>;
};

// Typed inside the app, plain values outside: the admin draws the form from the types, and a
// script that read flat values and wrote the document back would erase the shape. A panel session
// is what tells them apart.
const read = async (args: Args) => {
  const { req, value } = args;
  const followed = follows(value) ? await library(args) : undefined;
  const held = followed === undefined ? value : reconcile(value, followed);
  const own = sanitizeRichText(
    isShaped(held) ? shaped(held, clientConfig(req)?.shapes ?? {}) : held
  );
  if (req.payloadAPI === "local" || (await principalOf(req)).kind === "panel") return own;
  return flatten(own, await resolver(uploadUrls(own), args));
};

// Payload tells field hooks about `overrideAccess` on collection updates only; elsewhere a Local
// API call that names no user is the trusted one.
const trusted = ({ req, overrideAccess }: Args) =>
  overrideAccess ?? (req.payloadAPI === "local" && !req.user);

const change = (build: Gate) => async (args: Args) => {
  const { req, value, previousValue, field } = args;
  if (value === undefined) return value;
  if (!trusted(args) && !(await build({ req }))) {
    const before =
      previousValue === undefined && field.defaultValue !== undefined
        ? await getDefaultValue({
            defaultValue: field.defaultValue,
            locale: req.locale ?? undefined,
            req,
            user: req.user,
          })
        : previousValue;
    if (!changesOnlyContent(before, value)) {
      throw new GuardError(403, "Only a user who may build forms can change this form");
    }
  }
  return sanitizeRichText(value);
};

export const jsonFormServer = (guard: Guard<"build">, build: Gate): JsonFormServer => ({
  mayBuild: (req) => build({ req }),
  beforeChange: guard.hook<FieldHook>(change(build)),
  afterRead: guard.hook<FieldHook>(read),
});
