import type { Config, Endpoint, PayloadRequest, SanitizedConfig } from "payload";

import {
  createGuardedPlugin,
  type Gate,
  filter,
  gate,
  nobody,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { buildConfig } from "payload";

import type { RegisterEndpoint } from "../../src/server/guarded";

import { CAPABILITIES, PLUGIN_NAME } from "../../src/server/guarded";

type AccessFunction = (args: never) => unknown;

type FieldLike = {
  name?: string;
  access?: Record<string, AccessFunction | undefined>;
  fields?: FieldLike[];
  tabs?: { name?: string; fields?: FieldLike[] }[];
  blocks?: (BlockLike | string)[];
  blockReferences?: (BlockLike | string)[];
};

type BlockLike = { slug: string; fields: FieldLike[] };

type EntityLike = {
  slug: string;
  access?: Record<string, AccessFunction | undefined>;
  auth?: unknown;
  fields: FieldLike[];
  versions?: unknown;
};

export type Capability = "preview" | "editInline";

export type Capabilities = Record<Capability, Gate> & { mcp: Record<Capability, Gate> };

const DEFAULTABLE = new Set([
  "payload-folders",
  "payload-jobs",
  "payload-kv",
  "payload-locked-documents",
  "payload-preferences",
  "payload-query-presets",
]);

const FIELD_OPERATIONS = ["create", "read", "update"];

const signedIn = gate(({ req }) => Boolean(req.user));

const deniedOf = (req: PayloadRequest): unknown =>
  (req.user as { deniedCapabilities?: unknown } | null)?.deniedCapabilities;

const grantedUnlessDenied = (capability: Capability) =>
  gate(({ req }) => {
    const denied = deniedOf(req);
    return Boolean(req.user) && !(Array.isArray(denied) && denied.includes(capability));
  });

export const capabilitiesOfTheUsers = (): Capabilities => {
  const gates = {
    editInline: grantedUnlessDenied("editInline"),
    preview: grantedUnlessDenied("preview"),
  };
  return { ...gates, mcp: gates };
};

const wrapper = () => {
  const gates = new Map<AccessFunction, Gate>();
  const gateOf = (fn: AccessFunction): Gate => {
    const known = gates.get(fn);
    if (known) return known;
    const wrapped = gate(async (args) => Boolean(await (fn as (a: unknown) => unknown)(args)));
    gates.set(fn, wrapped);
    return wrapped;
  };
  const filterOf = (fn: AccessFunction | undefined) =>
    fn ? filter(fn as Parameters<typeof filter>[0]) : signedIn;
  return { filterOf, gateOf };
};

const fieldEntriesOf = (
  fields: readonly FieldLike[] | undefined,
  blocks: ReadonlyMap<string, BlockLike>,
  gateOf: (fn: AccessFunction) => Gate,
  prefix = "",
  into: Record<string, Record<string, Gate>> = {}
) => {
  for (const field of fields ?? []) {
    const path = field.name ? `${prefix}${field.name}` : "";
    const { access } = field;
    if (field.name && access) {
      into[path] = Object.fromEntries(
        FIELD_OPERATIONS.flatMap((operation) => {
          const fn = access[operation];
          return fn ? [[operation, gateOf(fn)]] : [];
        })
      );
    }
    fieldEntriesOf(field.fields, blocks, gateOf, field.name ? `${path}.` : prefix, into);
    for (const tab of field.tabs ?? []) {
      const tabPrefix = tab.name ? `${prefix}${tab.name}.` : prefix;
      fieldEntriesOf(tab.fields, blocks, gateOf, tabPrefix, into);
    }
    for (const entry of [...(field.blocks ?? []), ...(field.blockReferences ?? [])]) {
      const block = typeof entry === "string" ? blocks.get(entry) : entry;
      if (block) fieldEntriesOf(block.fields, blocks, gateOf, `${path}.${block.slug}.`, into);
    }
  }
  return into;
};

const policyOf = (config: Config, sanitized: SanitizedConfig, capabilities: Capabilities) => {
  const { filterOf, gateOf } = wrapper();
  const blocks = new Map(
    (config.blocks as BlockLike[] | undefined)?.map((block) => [block.slug, block])
  );
  const entryOf = ({ access = {}, auth, fields, versions }: EntityLike) => ({
    create: access.create ? gateOf(access.create) : signedIn,
    delete: filterOf(access.delete),
    fields: fieldEntriesOf(fields, blocks, gateOf),
    read: filterOf(access.read),
    update: filterOf(access.update),
    ...(versions ? { readVersions: filterOf(access.readVersions) } : {}),
    ...(auth ? { admin: access.admin ? gateOf(access.admin) : signedIn } : {}),
  });
  const globalEntryOf = ({ access = {}, fields, versions }: EntityLike) => ({
    fields: fieldEntriesOf(fields, blocks, gateOf),
    read: filterOf(access.read),
    update: filterOf(access.update),
    ...(versions ? { readVersions: filterOf(access.readVersions) } : {}),
  });
  const own = (config.collections ?? []) as unknown as EntityLike[];
  const ownSlugs = new Set(own.map(({ slug }) => slug));
  const internal = sanitized.collections
    .filter(({ slug }) => !ownSlugs.has(slug))
    .map(({ auth, slug }) => [
      slug,
      DEFAULTABLE.has(slug)
        ? "payload-default"
        : {
            create: nobody,
            delete: nobody,
            read: nobody,
            update: nobody,
            ...(auth ? { admin: nobody } : {}),
          },
    ]);
  return {
    collections: Object.fromEntries([
      ...own.map((collection) => [collection.slug, entryOf(collection)]),
      ...internal,
    ]),
    globals: Object.fromEntries(
      ((config.globals ?? []) as unknown as EntityLike[]).map((global) => [
        global.slug,
        globalEntryOf(global),
      ])
    ),
    jobs: { cancel: nobody, queue: nobody, run: nobody },
    plugins: { "visual-editing": capabilities },
  };
};

export const buildGuardedConfig = async (
  config: Config,
  capabilities: Capabilities
): Promise<SanitizedConfig> => {
  const sanitized = await buildConfig(config);
  return withAccessPolicy(policyOf(config, sanitized, capabilities) as never, sanitized);
};

export const withBody = <Req extends PayloadRequest>(req: Req, text: string): Req => {
  Object.defineProperty(req, "body", { configurable: true, value: new Response(text).body });
  return req;
};

export const endpointOf = async (register: RegisterEndpoint): Promise<Endpoint> => {
  const plugin = createGuardedPlugin({
    capabilities: CAPABILITIES,
    name: PLUGIN_NAME,
    setup: ({ config, guard }) => {
      register(guard);
      return config;
    },
  });
  const { endpoints = [] } = await plugin({ access: capabilitiesOfTheUsers() })({} as Config);
  return endpoints.at(-1) as Endpoint;
};
