import type {
  CollectionBeforeChangeHook,
  CollectionConfig,
  CollectionSlug,
  Config,
  Endpoint,
  Field,
  GlobalConfig,
  GlobalSlug,
  PayloadRequest,
  Plugin,
  SanitizedConfig,
} from "payload";

import {
  buildCapabilitiesEndpoint,
  buildEndpoint,
  type EndpointDefinition,
  type EndpointMethod,
} from "./endpoint";
import {
  type CollectionOperation,
  descriptorsOf,
  GUARD_KEY,
  MCP_ALL,
  MCP_KEY,
  type GlobalOperation,
  type PluginDescriptor,
} from "./descriptor";
import { assertBooted, checkBeforeInit } from "./boot";
import { GuardError } from "./errors";
import { isRefusal, logRefusal, reasonOf } from "./log";
import { type Caller, caller, pluginSystem, type System } from "./localApi";
import { buildTool, contributeToMcp, type SkillDefinition, type ToolDefinition } from "./mcp";
import { type Gate, gate, kindOf, nobody } from "./predicates";
import { principalOf } from "./principal";

type GuardSlug = CollectionSlug | GlobalSlug;

type Overrides<T> = Partial<Omit<T, "access" | "endpoints" | "fields" | "slug">> & {
  fields?: Field[];
};

type OwnedCollection = Omit<CollectionConfig, "access" | "endpoints"> & {
  access?: never;
  endpoints?: never;
  locked?: readonly CollectionOperation[];
  overrides?: Overrides<CollectionConfig>;
};

type OwnedGlobal = Omit<GlobalConfig, "access" | "endpoints"> & {
  access?: never;
  endpoints?: never;
  locked?: readonly GlobalOperation[];
  overrides?: Overrides<GlobalConfig>;
};

export interface HookTools {
  caller: Caller;
  system: (reason: string) => System<GuardSlug>;
}

type AnyHook = (args: never) => unknown;

export type HookArgs<H extends AnyHook> = Parameters<H>[0] & HookTools;

export interface Guard<TCaps extends string> {
  endpoint<const M extends EndpointMethod, I = unknown, R = unknown>(
    definition: EndpointDefinition<TCaps, M, I, R>
  ): void;
  tool<I>(definition: ToolDefinition<TCaps, I>): void;
  skill(definition: SkillDefinition): void;
  collection(definition: OwnedCollection): CollectionConfig;
  global(definition: OwnedGlobal): GlobalConfig;
  serverField<F extends Field>(field: F): F;
  stamp(
    fieldName: string,
    value: (args: { req: PayloadRequest; operation: "create" | "update" }) => unknown
  ): CollectionBeforeChangeHook;
  hook<H extends AnyHook>(fn: (args: HookArgs<H>) => ReturnType<H>): H;
  slug(input: unknown): GuardSlug;
  system(req: PayloadRequest, reason: string): System<GuardSlug>;
}

export interface GuardedPluginDefinition<TOptions, TCaps extends string> {
  name: string;
  capabilities: readonly TCaps[];
  owns?: (options: GuardedPluginOptions<TOptions, TCaps>) => {
    collections?: readonly string[];
    globals?: readonly string[];
  };
  manages?: (options: GuardedPluginOptions<TOptions, TCaps>) => readonly string[];
  reads?: (
    options: GuardedPluginOptions<TOptions, TCaps>,
    config: SanitizedConfig
  ) => readonly string[];
  setup: (args: {
    config: Config;
    options: GuardedPluginOptions<TOptions, TCaps>;
    guard: Guard<TCaps>;
  }) => Config | Promise<Config>;
}

export type GuardedPluginOptions<TOptions, TCaps extends string> = TOptions & {
  access: Record<TCaps, Gate> & { mcp?: Partial<Record<TCaps, Gate>> | typeof MCP_ALL };
};

const mergeHooks = (
  own: Record<string, unknown[] | undefined> = {},
  extra: Record<string, unknown[] | undefined> = {}
) =>
  Object.fromEntries(
    [...new Set([...Object.keys(own), ...Object.keys(extra)])].map((key) => [
      key,
      [...(own[key] ?? []), ...(extra[key] ?? [])],
    ])
  );

const withOverrides = <T extends { fields: Field[]; hooks?: object }>(
  base: T,
  overrides: Record<string, unknown> | undefined,
  label: string
): T => {
  if (!overrides) {
    return base;
  }
  for (const key of ["access", "endpoints", "slug"]) {
    if (key in overrides) {
      throw new TypeError(`[guard] ${label}: overrides cannot set "${key}"`);
    }
  }
  const { fields = [], hooks, ...rest } = overrides as { fields?: Field[]; hooks?: object };
  return {
    ...base,
    ...rest,
    fields: [...base.fields, ...fields],
    hooks: mergeHooks(base.hooks as Record<string, unknown[]>, hooks as Record<string, unknown[]>),
  };
};

const refuseAccessAndEndpoints = (definition: object, label: string) => {
  for (const key of ["access", "endpoints"]) {
    if (key in definition) {
      throw new TypeError(
        `[guard] ${label}: "${key}" is not accepted; access comes from the policy`
      );
    }
  }
};

interface Owned {
  collections: readonly string[];
  globals: readonly string[];
}

const ownEntity = <T extends CollectionConfig | GlobalConfig>(
  descriptor: PluginDescriptor,
  owned: Owned,
  kind: keyof Owned,
  { locked = [], overrides, ...definition }: (OwnedCollection | OwnedGlobal) & { slug: string }
) => {
  const label = `${descriptor.name} ${kind} ${definition.slug}`;
  refuseAccessAndEndpoints(definition, label);
  if (!owned[kind].includes(definition.slug)) {
    throw new TypeError(`[guard] ${label}: the slug is not in the plugin's owns().${kind}`);
  }
  (descriptor.locked[kind] as Record<string, readonly string[]>)[definition.slug] = locked;
  return withOverrides(definition as unknown as T, overrides, label);
};

const serverField = <F extends Field>(field: F): F => ({
  ...field,
  access: { ...(field as { access?: object }).access, create: nobody, update: nobody },
});

const stamp =
  (
    fieldName: string,
    value: (args: { req: PayloadRequest; operation: "create" | "update" }) => unknown
  ): CollectionBeforeChangeHook =>
  async ({ data, req, operation }) => {
    if (req.user) {
      data[fieldName] = await value({ req, operation });
    }
    return data;
  };

interface HookCallArgs {
  req: PayloadRequest;
  collection?: { slug: string } | null;
  global?: { slug: string } | null;
  field?: { name?: string };
  operation?: string;
}

const hookLabel = ({ collection, global, field, operation }: HookCallArgs) =>
  [
    collection ? `collections.${collection.slug}` : global ? `globals.${global.slug}` : "",
    field?.name ? `field ${field.name}` : "",
    operation ?? "",
  ]
    .filter(Boolean)
    .join(" ");

type BoundSystem = (req: PayloadRequest, reason: string) => System<GuardSlug>;

const boundSystemOf = (
  descriptor: PluginDescriptor,
  slugs: readonly string[],
  readsOf: (config: SanitizedConfig) => readonly string[]
): BoundSystem => {
  const reads = new WeakMap<SanitizedConfig, readonly string[]>();
  return (req, reason) => {
    const { config } = req.payload;
    if (!reads.has(config)) {
      reads.set(config, readsOf(config));
    }
    return pluginSystem(req, reason, slugs, { owner: descriptor, reads: reads.get(config) ?? [] });
  };
};

const guardedHook =
  (descriptor: PluginDescriptor, boundSystem: BoundSystem) =>
  <H extends AnyHook>(fn: (args: HookArgs<H>) => ReturnType<H>) =>
    (async (args: HookCallArgs) => {
      try {
        return await fn({
          ...args,
          caller: caller(args.req),
          system: (reason: string) => boundSystem(args.req, reason),
        } as HookArgs<H>);
      } catch (error) {
        if (isRefusal(error)) {
          await logRefusal(args.req, {
            plugin: descriptor.name,
            status: error.status,
            reason: reasonOf(error),
            hook: hookLabel(args),
          });
        }
        throw error;
      }
    }) as unknown as H;

const createGuard = <TCaps extends string>(
  descriptor: PluginDescriptor,
  owned: Owned,
  managed: readonly string[],
  readsOf: (config: SanitizedConfig) => readonly string[]
) => {
  const boundSystem = boundSystemOf(
    descriptor,
    [...owned.collections, ...owned.globals, ...managed],
    readsOf
  );
  const owner = { ...descriptor, system: boundSystem };
  const endpoints: Endpoint[] =
    descriptor.capabilities.length > 0 ? [buildCapabilitiesEndpoint(owner)] : [];
  const tools: ReturnType<typeof buildTool>[] = [];
  let skill: SkillDefinition | undefined;
  let open = true;
  const during =
    <A extends unknown[], R>(what: string, run: (...args: A) => R) =>
    (...args: A) => {
      if (!open) {
        throw new Error(
          `[guard] ${descriptor.name}: guard.${what}() can only be called during setup`
        );
      }
      return run(...args);
    };

  const guard: Guard<TCaps> = {
    endpoint: during("endpoint", (definition) => {
      const endpoint = buildEndpoint(owner, definition as never);
      if (endpoint) {
        endpoints.push(endpoint);
      }
    }),
    tool: during("tool", (definition) => {
      const { capability } = definition;
      const mcp = descriptor.mcp[capability];
      const panel = descriptor.access[capability];
      if (mcp && panel) {
        tools.push(buildTool(descriptor.name, definition, overMcp(panel, mcp)));
      }
    }),
    skill: during("skill", (definition) => {
      skill = definition;
    }),
    collection: during("collection", (definition) =>
      ownEntity<CollectionConfig>(descriptor, owned, "collections", definition)
    ),
    global: during("global", (definition) =>
      ownEntity<GlobalConfig>(descriptor, owned, "globals", definition)
    ),
    serverField,
    stamp,
    hook: guardedHook(descriptor, boundSystem),
    slug: (input) => {
      if (typeof input === "string" && managed.includes(input)) {
        return input as GuardSlug;
      }
      throw new GuardError(400, "Unknown collection");
    },
    system: boundSystem,
  };

  const close = () => {
    open = false;
    const missing = (["collections", "globals"] as const).flatMap((kind) =>
      owned[kind]
        .filter((slug) => !(slug in descriptor.locked[kind]))
        .map((slug) => `${kind}.${slug}`)
    );
    if (missing.length > 0) {
      throw new Error(
        `[guard] ${descriptor.name}: owned ${missing.join(", ")} must be created with guard.collection() or guard.global()`
      );
    }
    return { endpoints, tools, skill };
  };

  return { guard, close };
};

const grantProblems = (
  where: string,
  capabilities: readonly string[],
  grants: Record<string, unknown>,
  required: boolean
) => [
  ...capabilities
    .filter((cap) => (required || cap in grants) && kindOf(grants[cap]) !== "gate")
    .map((cap) => `${where}.${cap} must be a gate`),
  ...Object.keys(grants)
    .filter((key) => !capabilities.includes(key))
    .map((key) => `${where}.${key} is not a capability`),
];

const checkAccessOption = (name: string, capabilities: readonly string[], access: unknown) => {
  if (typeof access !== "object" || access === null) {
    throw new TypeError(`[guard] ${name}: the "access" option is required`);
  }
  const { [MCP_KEY]: mcp = {}, ...panel } = access as Record<string, unknown>;
  if (mcp === MCP_ALL) {
    const problems = grantProblems("access", capabilities, panel, true);
    if (problems.length > 0) {
      throw new TypeError(`[guard] ${name}: ${problems.join("; ")}`);
    }
    return;
  }
  const problems =
    typeof mcp === "object" && mcp !== null
      ? [
          ...grantProblems("access", capabilities, panel, true),
          ...grantProblems(
            `access.${MCP_KEY}`,
            capabilities,
            mcp as Record<string, unknown>,
            false
          ),
        ]
      : [`access.${MCP_KEY} must be "${MCP_ALL}" or an object of gates`];
  if (problems.length > 0) {
    throw new TypeError(`[guard] ${name}: ${problems.join("; ")}`);
  }
};

const overMcp = (panel: Gate, mcp: Gate): Gate =>
  mcp === panel
    ? panel
    : gate(async (args) => (await panel(args)) === true && (await mcp(args)) === true);

const byChannel = (panel: Gate, mcp: Gate | undefined): Gate =>
  gate(async ({ req }) => {
    const onMcp = (await principalOf(req)).channel === "mcp";
    const via = onMcp ? mcp && overMcp(panel, mcp) : panel;
    return via ? (await via({ req })) === true : false;
  });

const channelAwareAccess = (access: Record<string, Gate>, mcp: Record<string, Gate>) => ({
  ...Object.fromEntries(
    Object.entries(access).map(([capability, panel]) => [
      capability,
      byChannel(panel, mcp[capability]),
    ])
  ),
  [MCP_KEY]: mcp,
});

const PLUGIN_NAME = /^[a-z][a-z0-9-]*$/u;

export const createGuardedPlugin =
  <TOptions = object, const TCaps extends string = string>(
    definition: GuardedPluginDefinition<TOptions, TCaps>
  ) =>
  (options: GuardedPluginOptions<TOptions, TCaps>): Plugin =>
  async (incoming) => {
    const { name, capabilities } = definition;
    if (!PLUGIN_NAME.test(name)) {
      throw new TypeError(
        `[guard] the plugin name "${name}" must be lowercase letters, digits and dashes; it becomes the endpoint path prefix`
      );
    }
    if ((capabilities as readonly string[]).includes(MCP_KEY)) {
      throw new TypeError(`[guard] ${name}: "${MCP_KEY}" is reserved and cannot be a capability`);
    }
    checkAccessOption(name, capabilities, options?.access);
    const { mcp = {}, ...access } = options.access;
    const existing = descriptorsOf(incoming);
    if (existing.some((plugin) => plugin.name === name)) {
      throw new Error(`[guard] the plugin "${name}" is installed twice`);
    }
    const owns = definition.owns?.(options) ?? {};
    const descriptor: PluginDescriptor = {
      name,
      capabilities,
      access: access as Record<string, Gate>,
      mcp: (mcp === MCP_ALL ? access : mcp) as Record<string, Gate>,
      locked: { collections: {}, globals: {} },
    };
    const { guard, close } = createGuard<TCaps>(
      descriptor,
      { collections: owns.collections ?? [], globals: owns.globals ?? [] },
      definition.manages?.(options) ?? [],
      (sanitized) => definition.reads?.(options, sanitized) ?? []
    );
    const config = await definition.setup({
      config: incoming,
      options: {
        ...options,
        access: channelAwareAccess(descriptor.access, descriptor.mcp) as never,
      },
      guard,
    });
    const { endpoints, tools, skill } = close();
    contributeToMcp(incoming, name, tools, MCP_KEY in options.access ? skill : undefined);
    return {
      ...config,
      ...(config.db && {
        db: checkBeforeInit(config.db, (payload) =>
          assertBooted(payload.config, `the plugin "${name}"`)
        ),
      }),
      endpoints: [...(config.endpoints ?? []), ...endpoints],
      custom: { ...config.custom, [GUARD_KEY]: { plugins: [...existing, descriptor] } },
    };
  };
