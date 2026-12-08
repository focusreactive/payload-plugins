import {
  buildConfig,
  type Endpoint,
  Forbidden,
  type PayloadRequest,
  type SanitizedConfig,
} from "payload";

import { assertNotFailed, checkBeforeInit, failBoot } from "./boot";
import { censusOf, endpointsOf, lockEndpoints } from "./census";
import {
  type AccessibleField,
  type BlocksBySlug,
  blocksBySlug,
  type FieldOperation,
  fieldsByPath,
} from "./fields";
import {
  type Filter,
  forVersions,
  type Gate,
  isForVersions,
  kindOf,
  nobody,
  serviceKeysOf,
} from "./predicates";
import { descriptorsOf, type PluginDescriptor } from "./descriptor";
import { principalOf } from "./principal";
import { logPolicyRefusal, type RefusalListener } from "./log";
import { type AppliedPolicy, registry } from "./registry";

export interface AllowedEndpoint {
  method: string;
  path: string;
  reason: string;
}

type FieldPolicy = Record<string, Partial<Record<FieldOperation, Gate>>>;

type CollectionEntry<IsAuth extends boolean> = {
  create: Gate;
  read: Filter;
  update: Filter;
  delete: Filter;
  readVersions?: Filter;
  unlock?: Filter;
  fields?: FieldPolicy;
} & (IsAuth extends true ? { admin: Gate } : { admin?: never });

interface GlobalEntry {
  read: Filter;
  update: Filter;
  readVersions?: Filter;
  fields?: FieldPolicy;
}

interface JobsEntry {
  run: Gate;
  queue: Gate;
  cancel: Gate;
}

type DefaultableSlug =
  | "payload-folders"
  | "payload-jobs"
  | "payload-kv"
  | "payload-locked-documents"
  | "payload-preferences";

type CollectionPolicy<C extends GeneratedShape, S> = S extends "payload-query-presets"
  ? "payload-default"
  : S extends DefaultableSlug
    ? CollectionEntry<false> | "payload-default"
    : CollectionEntry<S extends keyof C["auth"] ? true : false>;

interface GeneratedShape {
  collections: object;
  globals: object;
  auth: object;
}

type GlobalsPolicy<C extends GeneratedShape> = {
  [S in keyof C["globals"] & string]: GlobalEntry;
};

export type AccessPolicy<C extends GeneratedShape> = {
  collections: { [S in keyof C["collections"] & string]: CollectionPolicy<C, S> };
  jobs: JobsEntry;
  plugins: Record<string, Record<string, Gate>>;
  allowedEndpoints?: readonly AllowedEndpoint[];
} & ([keyof C["globals"] & string] extends [never]
  ? { globals?: GlobalsPolicy<C> }
  : { globals: GlobalsPolicy<C> });

interface PolicyShape {
  collections: Record<string, CollectionEntry<boolean> | "payload-default">;
  globals?: Record<string, GlobalEntry>;
  jobs: JobsEntry;
  plugins: Record<string, Record<string, Gate>>;
  allowedEndpoints?: readonly AllowedEndpoint[];
}

export const defineAccessPolicy = <const P extends PolicyShape>(policy: P): P => policy;

const QUERY_PRESETS = "payload-query-presets";

const ENTRY_HINTS_FOR_INTERNALS_WITHOUT_DEFAULT: Record<string, string> = {
  "collections.payload-migrations":
    "write { create: nobody, read: <a gate for admins>, update: nobody, delete: nobody }; Payload gives it no access of its own, which lets any logged-in user read it",
  "globals.payload-jobs-stats":
    "write { read: nobody, update: nobody }; Payload's job scheduler keeps its state there and reads and writes it through the database adapter, so no user needs it",
};

const missingEntry = (where: string) =>
  ENTRY_HINTS_FOR_INTERNALS_WITHOUT_DEFAULT[where]
    ? `${where}: no entry in the policy; ${ENTRY_HINTS_FOR_INTERNALS_WITHOUT_DEFAULT[where]}`
    : `${where}: no entry in the policy`;
const COLLECTION_OPERATIONS = [
  "create",
  "read",
  "update",
  "delete",
  "readVersions",
  "unlock",
  "admin",
] as const;
const GLOBAL_OPERATIONS = ["read", "update", "readVersions"] as const;
const FIELD_OPERATIONS: readonly FieldOperation[] = ["create", "read", "update"];
const GATE_KEYS = new Set(["create", "admin"]);
const READ_RULE = /^(?:collections|globals)\..+\.read$/u;

type Access = Record<string, unknown>;
interface Entity {
  slug: string;
  access: unknown;
  fields: unknown[];
  flattenedFields?: unknown[];
  versions?: unknown;
}

const buildReference = (config: SanitizedConfig) =>
  buildConfig({
    secret: "guard-reference",
    telemetry: false,
    db: config.db,
    admin: { user: "guard-users" },
    collections: [
      {
        slug: "guard-users",
        auth: { maxLoginAttempts: 5, useAPIKey: { reveal: true }, verify: true },
        fields: [],
      },
      {
        slug: "guard-documents",
        upload: true,
        folders: true,
        trash: true,
        orderable: true,
        enableQueryPresets: true,
        versions: { drafts: true },
        fields: [],
      },
    ],
    globals: [{ slug: "guard-global", versions: { drafts: true }, fields: [] }],
    jobs: { tasks: [{ slug: "guard-task", handler: () => ({ output: {} }) }] },
  });

// Payload creates some handlers per config, so they are recognised by their place and source text; the twin reference tells which.
const coreHandlersOf = (reference: SanitizedConfig, twin: SanitizedConfig) => {
  const theirs = endpointsOf(twin);
  const handlers = new Set<unknown>();
  const sources = new Map<string, string>();
  for (const [index, endpoint] of endpointsOf(reference).entries()) {
    if (endpoint.handler === theirs[index]?.handler) {
      handlers.add(endpoint.handler);
    } else {
      sources.set(endpoint.key, String(endpoint.handler));
    }
  }
  return { handlers, sources };
};

const coreOf = (reference: SanitizedConfig) => {
  const entities = [...reference.collections, ...reference.globals] as unknown as Entity[];
  const blocks = blocksBySlug(reference.blocks);
  const accessFunctionsOf = (entity: Entity) => [
    ...Object.values(entity.access as Access),
    ...[...fieldsByPath(entity, blocks).values()].flatMap((objects) =>
      [...objects].flatMap((field) => Object.values(field.access ?? {}))
    ),
  ];
  return new Set([
    ...entities.flatMap(accessFunctionsOf),
    ...Object.values(reference.jobs.access ?? {}),
  ]);
};

const loadGraphQL = async () => {
  try {
    return await import("graphql");
  } catch {
    return undefined;
  }
};

class PolicyCheck {
  readonly problems: string[] = [];
  readonly serviceKeyCollections = new Set<string>();
  private readonly assigned = new Set<unknown>();
  private readonly coreAccess: ReadonlySet<unknown>;
  private readonly blocks: BlocksBySlug;
  private readonly entries = new Map<AccessibleField, Map<string, string>>();
  private readonly ids = new Map<unknown, number>();

  constructor(coreAccess: ReadonlySet<unknown>, blocks: BlocksBySlug) {
    this.coreAccess = coreAccess;
    this.blocks = blocks;
  }

  problem(message: string) {
    this.problems.push(message);
  }

  predicate(where: string, value: unknown, kind: "gate" | "filter", required: boolean) {
    for (const slug of serviceKeysOf(value)) {
      this.serviceKeyCollections.add(slug);
      if (!READ_RULE.test(where)) {
        this.problem(`${where}: serviceKey("${slug}") is accepted only in read rules`);
      }
    }
    if (value === undefined) {
      if (required) {
        this.problem(`${where}: missing`);
      }
      return false;
    }
    const actual = kindOf(value);
    if (!actual) {
      this.problem(`${where}: must be made with gate() or filter()`);
      return false;
    }
    if (kind === "gate" && actual !== "gate") {
      this.problem(`${where}: must be a gate, not a filter`);
      return false;
    }
    return true;
  }

  unknownKeys(where: string, value: object, allowed: readonly string[]) {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) {
        this.problem(`${where}.${key}: unknown key`);
      }
    }
  }

  assign(target: Access, key: string, value: unknown) {
    target[key] = value;
    this.assigned.add(value);
  }

  accepts(value: unknown) {
    return (
      value === undefined ||
      value === nobody ||
      this.assigned.has(value) ||
      this.coreAccess.has(value)
    );
  }

  private signature(rules: FieldPolicy[string] | undefined) {
    return FIELD_OPERATIONS.map((operation) => {
      const value = rules?.[operation];
      if (value !== undefined && !this.ids.has(value)) {
        this.ids.set(value, this.ids.size + 1);
      }
      return value === undefined ? "-" : this.ids.get(value);
    }).join(",");
  }

  private record(field: AccessibleField, label: string, rules: FieldPolicy[string] | undefined) {
    const labels = this.entries.get(field) ?? new Map<string, string>();
    labels.set(label, this.signature(rules));
    this.entries.set(field, labels);
  }

  sharedFields() {
    for (const labels of this.entries.values()) {
      if (new Set(labels.values()).size > 1) {
        const [first, ...others] = [...labels.keys()];
        this.problem(
          `${first}: the field is shared with ${others.join(", ")} (a block used in several places); give each the same field entry`
        );
      }
    }
  }

  blockFields(blocks: readonly Entity[]) {
    for (const block of blocks) {
      this.auditFields(`blocks.${block.slug}`, block);
    }
  }

  fields(where: string, entity: Entity, policy: FieldPolicy = {}) {
    const byPath = fieldsByPath(entity, this.blocks);
    const pathsOfAccess = new Map<unknown, Set<string>>();
    for (const [path, objects] of byPath) {
      for (const field of objects) {
        if (field.access) {
          pathsOfAccess.set(field.access, (pathsOfAccess.get(field.access) ?? new Set()).add(path));
        }
      }
    }
    for (const [path, objects] of byPath) {
      for (const field of objects) {
        this.record(field, `${where}.fields.${path}`, policy[path]);
      }
    }
    for (const [path, rules] of Object.entries(policy)) {
      const objects = byPath.get(path);
      if (!objects) {
        this.problem(`${where}.fields.${path}: no such field`);
        continue;
      }
      this.unknownKeys(`${where}.fields.${path}`, rules, FIELD_OPERATIONS);
      const valid = Object.entries(rules).filter(([operation, value]) =>
        this.predicate(`${where}.fields.${path}.${operation}`, value, "gate", false)
      );
      const existing = [...objects].find((field) => field.access)?.access;
      const exclusive = existing && pathsOfAccess.get(existing)?.size === 1;
      const access = (exclusive ? existing : { ...existing }) as Access;
      for (const field of objects) {
        field.access = access;
      }
      for (const [operation, value] of valid) {
        this.assign(access, operation, value);
      }
    }
  }

  audit(where: string, entity: Entity, operations: readonly string[], withFields: boolean) {
    for (const operation of operations) {
      if (!this.accepts((entity.access as Access)[operation])) {
        this.problem(`${where}.access.${operation}: hand-written access; set it in the policy`);
      }
    }
    if (withFields) {
      this.auditFields(where, entity);
    }
  }

  private auditFields(where: string, entity: Entity) {
    for (const [path, objects] of fieldsByPath(entity, this.blocks)) {
      for (const operation of FIELD_OPERATIONS) {
        if ([...objects].some((field) => !this.accepts(field.access?.[operation]))) {
          this.problem(
            `${where}.fields.${path}.${operation}: hand-written field access; set it in the policy`
          );
        }
      }
    }
  }
}

// Payload's defaults for its internal collections admit any signed-in user, which includes users of another auth collection.
const panelOnly = (access: Access): Access =>
  Object.fromEntries(
    Object.entries(access).map(([operation, original]) => [
      operation,
      typeof original === "function"
        ? async (args: { req: PayloadRequest }) =>
            (await principalOf(args.req)).kind === "panel" ? original(args) : false
        : original,
    ])
  );

// Payload's preference endpoints check only that a user exists and write through the database adapter, so no access function runs.
const panelOnlyPreferences = (config: SanitizedConfig, coreHandlers: Set<unknown>) => {
  const preferences = config.collections.find(
    (collection) => (collection.slug as string) === "payload-preferences"
  );
  if (!preferences?.endpoints) {
    return;
  }
  preferences.endpoints = preferences.endpoints.map((endpoint): Endpoint => {
    if (!coreHandlers.has(endpoint.handler)) {
      return endpoint;
    }
    const handler: Endpoint["handler"] = async (req) => {
      if (req.user && (await principalOf(req)).kind !== "panel") {
        throw new Forbidden(req.t);
      }
      return await endpoint.handler(req);
    };
    coreHandlers.add(handler);
    return { ...endpoint, handler };
  });
};

const applyCollections = (check: PolicyCheck, config: SanitizedConfig, policy: PolicyShape) => {
  const folders = config.folders ? config.folders.slug : "payload-folders";
  const defaultable = new Set<string>([
    folders,
    "payload-jobs",
    "payload-kv",
    "payload-locked-documents",
    "payload-preferences",
    QUERY_PRESETS,
  ]);
  const internal = new Set([...defaultable, "payload-migrations"]);
  for (const collection of config.collections as unknown as (Entity & { auth?: unknown })[]) {
    const where = `collections.${collection.slug}`;
    const entry = policy.collections[collection.slug];
    if (entry === undefined) {
      check.problem(missingEntry(where));
      continue;
    }
    if (entry === "payload-default") {
      if (!defaultable.has(collection.slug)) {
        check.problem(
          ENTRY_HINTS_FOR_INTERNALS_WITHOUT_DEFAULT[where]
            ? `${where}: "payload-default" is not accepted; ${ENTRY_HINTS_FOR_INTERNALS_WITHOUT_DEFAULT[where]}`
            : `${where}: "payload-default" is accepted only for Payload-internal collections`
        );
      }
      collection.access = panelOnly(collection.access as Access);
      continue;
    }
    if (collection.slug === QUERY_PRESETS) {
      check.problem(`${where}: only "payload-default" is accepted for query presets`);
      continue;
    }
    check.unknownKeys(where, entry, [...COLLECTION_OPERATIONS, "fields"]);
    const required: Record<string, boolean> = {
      create: true,
      read: true,
      update: true,
      delete: true,
      readVersions: Boolean(collection.versions),
      unlock: false,
      admin: Boolean(collection.auth),
    };
    if (!collection.auth && "admin" in entry) {
      check.problem(`${where}.admin: only auth collections take "admin"`);
    }
    for (const operation of COLLECTION_OPERATIONS) {
      const value = (entry as Access)[operation];
      const kind = GATE_KEYS.has(operation) ? "gate" : "filter";
      if (check.predicate(`${where}.${operation}`, value, kind, required[operation] as boolean)) {
        const forOperation =
          operation === "readVersions" && !isForVersions(value)
            ? forVersions(value as Filter)
            : value;
        check.assign(collection.access as Access, operation, forOperation);
      }
    }
    check.fields(where, collection, entry.fields);
    check.audit(where, collection, COLLECTION_OPERATIONS, !internal.has(collection.slug));
  }
  const slugs = new Set(config.collections.map((collection) => collection.slug as string));
  for (const slug of Object.keys(policy.collections)) {
    if (!slugs.has(slug)) {
      check.problem(`collections.${slug}: no such collection`);
    }
  }
};

const applyGlobals = (check: PolicyCheck, config: SanitizedConfig, policy: PolicyShape) => {
  const globals = policy.globals ?? {};
  for (const global of config.globals as unknown as Entity[]) {
    const where = `globals.${global.slug}`;
    const entry: unknown = globals[global.slug];
    if (entry === undefined) {
      check.problem(missingEntry(where));
      continue;
    }
    if (typeof entry !== "object" || entry === null) {
      check.problem(
        `${where}: a global takes an entry with read and update${ENTRY_HINTS_FOR_INTERNALS_WITHOUT_DEFAULT[where] ? `; ${ENTRY_HINTS_FOR_INTERNALS_WITHOUT_DEFAULT[where]}` : ""}`
      );
      continue;
    }
    const typed = entry as GlobalEntry;
    check.unknownKeys(where, typed, [...GLOBAL_OPERATIONS, "fields"]);
    for (const operation of GLOBAL_OPERATIONS) {
      const value = typed[operation];
      const required = operation !== "readVersions" || Boolean(global.versions);
      if (check.predicate(`${where}.${operation}`, value, "filter", required)) {
        const forOperation =
          operation === "readVersions" && !isForVersions(value)
            ? forVersions(value as Filter)
            : value;
        check.assign(global.access as Access, operation, forOperation);
      }
    }
    check.fields(where, global, typed.fields);
    check.audit(where, global, GLOBAL_OPERATIONS, true);
  }
  const slugs = new Set(config.globals.map((global) => global.slug as string));
  for (const slug of Object.keys(globals)) {
    if (!slugs.has(slug)) {
      check.problem(`globals.${slug}: no such global`);
    }
  }
};

const applyJobs = (check: PolicyCheck, config: SanitizedConfig, policy: PolicyShape) => {
  if (!policy.jobs) {
    check.problem("jobs: no entry in the policy");
    return;
  }
  check.unknownKeys("jobs", policy.jobs, ["run", "queue", "cancel"]);
  for (const operation of ["run", "queue", "cancel"] as const) {
    if (check.predicate(`jobs.${operation}`, policy.jobs[operation], "gate", true)) {
      check.assign(config.jobs.access as Access, operation, policy.jobs[operation]);
    }
  }
};

const checkLocked = (check: PolicyCheck, plugin: PluginDescriptor, policy: PolicyShape) => {
  for (const kind of ["collections", "globals"] as const) {
    for (const [slug, operations] of Object.entries(plugin.locked[kind])) {
      const entry: unknown = policy[kind]?.[slug];
      for (const operation of operations) {
        if (typeof entry !== "object" || (entry as Access)[operation] !== nobody) {
          check.problem(
            `${kind}.${slug}.${operation}: locked by the plugin "${plugin.name}"; the policy must say nobody`
          );
        }
      }
    }
  }
};

const checkPlugins = (check: PolicyCheck, config: SanitizedConfig, policy: PolicyShape) => {
  const plugins = policy.plugins ?? {};
  const descriptors = descriptorsOf(config);
  const collectionSlugs = new Set(
    config.collections.map((collection) => collection.slug as string)
  );
  for (const plugin of descriptors) {
    const where = `plugins.${plugin.name}`;
    if (collectionSlugs.has(plugin.name)) {
      check.problem(
        `${where}: the plugin "${plugin.name}" has the slug of the collection "${plugin.name}"; Payload routes /api/${plugin.name}/* to the collection, so the plugin's endpoints are never reached. Rename the plugin`
      );
    }
    if (plugin.name.startsWith("globals")) {
      check.problem(
        `${where}: the plugin name "${plugin.name}" starts with "globals"; Payload routes /api/globals* to globals, so the plugin's endpoints are never reached. Rename the plugin`
      );
    }
    checkLocked(check, plugin, policy);
    const entry = plugins[plugin.name];
    if (!entry) {
      check.problem(`${where}: no entry in the policy`);
      continue;
    }
    check.unknownKeys(where, entry, plugin.capabilities);
    for (const capability of plugin.capabilities) {
      if (!check.predicate(`${where}.${capability}`, entry[capability], "gate", true)) {
        continue;
      }
      if (entry[capability] !== plugin.access[capability]) {
        check.problem(
          `${where}.${capability}: the plugin was given a different gate; pass accessPolicy.plugins.${plugin.name}`
        );
      }
    }
  }
  const names = new Set(descriptors.map((plugin) => plugin.name));
  for (const name of Object.keys(plugins)) {
    if (!names.has(name)) {
      check.problem(`plugins.${name}: no such guarded plugin`);
    }
  }
};

const checkServiceKeys = (check: PolicyCheck, config: SanitizedConfig, policy: PolicyShape) => {
  for (const slug of check.serviceKeyCollections) {
    const key = `serviceKey("${slug}")`;
    const collection = config.collections.find((candidate) => candidate.slug === slug);
    if (!collection) {
      check.problem(`${key}: no such collection`);
      continue;
    }
    const where = `collections.${slug}`;
    if (slug === config.admin.user) {
      check.problem(
        `${where}: ${key} cannot name the admin user collection; give the keys a collection of their own`
      );
    }
    if (!collection.auth?.useAPIKey) {
      check.problem(`${where}.auth.useAPIKey: ${key} needs API keys enabled`);
    }
    if (collection.auth?.disableLocalStrategy !== true) {
      check.problem(
        `${where}.auth.disableLocalStrategy: ${key} needs true, so nobody signs in to the collection with a password`
      );
    }
    const entry = policy.collections[slug];
    if (typeof entry !== "object" || entry.admin !== nobody) {
      check.problem(`${where}.admin: ${key} needs nobody, so a key never opens the admin`);
    }
  }
};

const censusProblems = (config: SanitizedConfig, allowed: readonly AllowedEndpoint[]) =>
  censusOf(config).endpoints.flatMap((endpoint) => {
    if (endpoint.origin === "core") {
      return [];
    }
    const id = `${endpoint.method} ${endpoint.path}`;
    if (endpoint.scope !== "root") {
      return [
        `${id} on the ${endpoint.scope} ${endpoint.owner}: custom ${endpoint.scope} endpoints are not allowed`,
      ];
    }
    const listed = allowed.some(
      (entry) => entry.method.toUpperCase() === endpoint.method && entry.path === endpoint.path
    );
    return endpoint.origin === "unregistered" && !listed
      ? [`${id}: not made by the guard and not in policy.allowedEndpoints`]
      : [];
  });

const failWith = (config: SanitizedConfig, title: string, problems: readonly string[]) => {
  if (problems.length > 0) {
    failBoot(
      config,
      new Error(`[guard] ${title}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`)
    );
  }
};

const CENSUS_FAILED = "the endpoint census failed";

const adoptShallowCopy = (original: SanitizedConfig, actual: SanitizedConfig) => {
  assertNotFailed(original);
  assertNotFailed(actual);
  const applied = registry.applied.get(original);
  if (actual === original || !applied) {
    return;
  }
  const keys = new Set([...Reflect.ownKeys(original), ...Reflect.ownKeys(actual)]);
  const changed = [...keys].filter(
    (key) => Reflect.get(original, key) !== Reflect.get(actual, key)
  );
  if (changed.length > 0) {
    failBoot(
      actual,
      new Error(
        `[guard] Payload got a copy of the config that withAccessPolicy() returned, with ${changed.map(String).join(", ")} changed after the policy was applied. Make that change inside buildConfig() or in a plugin, and give Payload the config that withAccessPolicy() returns.`
      )
    );
  }
  registry.applied.set(actual, applied);
};

interface PolicyOptions {
  onRefusal?: RefusalListener;
}

export const withAccessPolicy = async (
  policy: PolicyShape,
  input: SanitizedConfig | Promise<SanitizedConfig>,
  { onRefusal }: PolicyOptions = {}
): Promise<SanitizedConfig> => {
  const config = await input;
  assertNotFailed(config);
  if (registry.applied.has(config)) {
    throw new Error("[guard] withAccessPolicy() was already applied to this config");
  }
  if (onRefusal !== undefined && typeof onRefusal !== "function") {
    throw new TypeError("[guard] withAccessPolicy(): onRefusal must be a function");
  }
  config.db = checkBeforeInit(config.db, (payload) => adoptShallowCopy(config, payload.config));
  const reference = await buildReference(config);
  const core = coreHandlersOf(reference, await buildReference(config));
  const check = new PolicyCheck(coreOf(reference), blocksBySlug(config.blocks));
  check.unknownKeys("policy", policy, [
    "collections",
    "globals",
    "jobs",
    "plugins",
    "allowedEndpoints",
  ]);
  applyCollections(check, config, policy);
  applyGlobals(check, config, policy);
  check.blockFields((config.blocks ?? []) as unknown as Entity[]);
  check.sharedFields();
  applyJobs(check, config, policy);
  checkPlugins(check, config, policy);
  checkServiceKeys(check, config, policy);
  failWith(config, "the access policy does not match the config", check.problems);

  const allowedEndpoints = policy.allowedEndpoints ?? [];
  config.loggingLevels = {
    GuardError: "info",
    ...config.loggingLevels,
  } as typeof config.loggingLevels;
  config.hooks.afterError = [...(config.hooks.afterError ?? []), logPolicyRefusal];
  panelOnlyPreferences(config, core.handlers);
  const applied: AppliedPolicy = {
    coreHandlers: core.handlers,
    coreSources: core.sources,
    graphQL: await loadGraphQL(),
    ...(onRefusal && { onRefusal }),
  };
  registry.applied.set(config, applied);
  failWith(config, CENSUS_FAILED, censusProblems(config, allowedEndpoints));
  const endpoints = lockEndpoints(config, applied);
  const onInit = config.onInit;
  config.onInit = async (payload) => {
    endpoints.open();
    try {
      await onInit?.(payload);
    } finally {
      endpoints.freeze();
      failWith(payload.config, CENSUS_FAILED, censusProblems(payload.config, allowedEndpoints));
    }
  };
  return config;
};
