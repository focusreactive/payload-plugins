import { GuardError, principalOf } from "@focus-reactive/payload-plugin-guard";
import type { Gate, Guard, HookArgs } from "@focus-reactive/payload-plugin-guard";
import { getDefaultValue } from "payload";
import type { CollectionSlug, FieldHook, GlobalSlug, PayloadRequest } from "payload";
import { CONFIG_KEY } from "../config.js";
import type { JsonFormClientConfig, JsonFormServer } from "../config.js";
import { follows, reconcile } from "../library/reconcileSection.js";
import { changesOnlyContent } from "./form.js";
import { MARKER } from "./index.js";
import type { Mark } from "./index.js";
import { sanitizeRichText } from "./sanitize.js";
import { isShaped, shaped } from "./shaped.js";
import { flatten, uploadUrls } from "./typedJson.js";

const RICH_TEXT_LIMIT = 100_000;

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
  if (!overrideAccess) return caller.findGlobalOrNull({ slug, depth: 0 });
  // security-allow local-api: only for a document read that itself has access off (a trusted Local API call), so the library it follows is read with the same rights
  return req.payload.findGlobal({ slug, depth: 0, req, overrideAccess: true });
};

const readLibrary = async (args: Args, at: Library) => {
  const doc = await libraryDocument(args, at.global as GlobalSlug);
  return doc === null ? undefined : ((doc as Record<string, unknown>)[at.field] ?? null);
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

// The panel and the Local API get the typed value: a script that wrote flat values back would erase the shape.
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

const overrides = new WeakMap<PayloadRequest, boolean>();

// Field `beforeChange` hooks get no `overrideAccess`, but `beforeValidate` hooks get it on every operation.
const remember = ({ req, overrideAccess }: Args) => {
  overrides.set(req, Boolean(overrideAccess));
  return undefined;
};

const trusted = ({ req, overrideAccess }: Args) => overrideAccess ?? overrides.get(req) ?? false;

const dig = (from: unknown, keys: string[]): unknown =>
  keys.reduce<unknown>(
    (at, key) => (at && typeof at === "object" ? (at as Record<string, unknown>)[key] : undefined),
    from
  );

const otherRows = ({ data, field, originalDoc, path }: Args): unknown[] => {
  if (!(field.custom?.[MARKER] as Mark | undefined)?.rows) return [];
  const keys = path.map(String);
  const at = keys.findLastIndex((key) => /^\d+$/u.test(key));
  if (at < 0) return [];
  let stored: unknown = originalDoc;
  for (const [index, key] of keys.slice(0, at).entries()) {
    if (!/^\d+$/u.test(key)) {
      stored = dig(stored, [key]);
      continue;
    }
    const id = dig(data, [...keys.slice(0, index + 1), "id"]);
    stored = Array.isArray(stored)
      ? stored.find((row) => id !== undefined && dig(row, ["id"]) === id)
      : undefined;
  }
  const list = stored;
  if (!Array.isArray(list)) return [];
  const rest = keys.slice(at + 1);
  const own = dig(data, [...keys.slice(0, at + 1), "id"]);
  return list.flatMap((row) => {
    const value = own !== undefined && dig(row, ["id"]) === own ? undefined : dig(row, rest);
    return Array.isArray(value) ? value : [];
  });
};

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
    if (!changesOnlyContent(before, value, otherRows(args))) {
      throw new GuardError(403, "Only a user who may build forms can change this form");
    }
  }
  return sanitizeRichText(value, RICH_TEXT_LIMIT);
};

export const jsonFormServer = (guard: Guard<"build">, build: Gate): JsonFormServer => ({
  mayBuild: (req) => build({ req }),
  beforeValidate: guard.hook<FieldHook>(remember),
  beforeChange: guard.hook<FieldHook>(change(build)),
  afterRead: guard.hook<FieldHook>(read),
});
