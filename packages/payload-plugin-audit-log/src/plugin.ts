import { createGuardedPlugin, type Guard } from "@focus-reactive/payload-plugin-guard";
import type { BaseDatabaseAdapter, CollectionConfig, Config, Payload } from "payload";
import { z } from "zod";
import { buildAuditCollection } from "./collection/auditCollection";
import {
  type AuditCapability,
  CUSTOM_CONFIG_KEY,
  DEFAULT_FOLDERS_SLUG,
  SYSTEM_CONFIG_KEY,
  DEFAULT_SLUG,
  AUDIT_ACTIONS,
  GUARD_NAME,
  LOG_PREFIX,
  MCP_MAX_LIMIT,
} from "./constants";
import { deferAuditWritesToCommit } from "./core/failOpenInsert";
import { captureMainGlobals } from "./db/mainGlobalCapture";
import { captureWrittenDocs } from "./db/writtenDocCapture";
import { registerExportEndpoint } from "./export/exportEndpoint";
import { withCollectionAudit } from "./hooks/collectionHooks";
import { buildFailedLoginHook } from "./hooks/failedLoginHook";
import { withGlobalAudit } from "./hooks/globalHooks";
import { AUDIT_SKILL } from "./mcp/skill";
import { MAX_FILTER_LENGTH, parseQueryEventsInput, queryEvents } from "./mcp/queryEvents";
import { normalizeOptions } from "./options";
import type { ResolvedOptions } from "./options";
import { buildPurgeTask } from "./retention/purgeTask";
import type { AuditLogPluginOptions } from "./types";

function auditEach<T extends { slug: string }>(
  configs: T[] | undefined,
  excluded: ReadonlySet<string>,
  withAudit: (config: T) => T
): T[] {
  return (configs ?? []).map((config) => (excluded.has(config.slug) ? config : withAudit(config)));
}

function auditFolders(
  folders: Config["folders"],
  excluded: ReadonlySet<string>,
  withAudit: (collection: CollectionConfig) => CollectionConfig
): Config["folders"] {
  if (folders === false || excluded.has(folders?.slug ?? DEFAULT_FOLDERS_SLUG)) return folders;
  return {
    ...folders,
    collectionOverrides: [
      ...(folders?.collectionOverrides ?? []),
      ({ collection }) => withAudit(collection),
    ],
  };
}

const withPurgeTask = (jobs: Config["jobs"], opts: ResolvedOptions): Config["jobs"] =>
  opts.retention
    ? { ...jobs, tasks: [...(jobs?.tasks ?? []), buildPurgeTask(opts, opts.retention)] }
    : jobs;

type AuditAdapter = (payload: Payload, adapter: BaseDatabaseAdapter) => void;

const auditedWhenCreated = (db: Config["db"], audit: AuditAdapter): Config["db"] => ({
  ...db,
  init: (args) => {
    const adapter = db.init(args);
    audit(args.payload, adapter);
    return adapter;
  },
});

const auditAdapter: AuditAdapter = (payload, adapter) => {
  deferAuditWritesToCommit(payload, adapter);
  captureMainGlobals(adapter);
  captureWrittenDocs(payload, adapter);
};

const MCP_PLUGIN = "@payloadcms/plugin-mcp";
const MCP_KEYS_COLLECTION = "payload-mcp-api-keys";

interface McpPluginOptions {
  overrideApiKeyCollection?: (collection: CollectionConfig) => CollectionConfig;
}

const mcpOptionsOf = (config: Config) =>
  (
    config.plugins?.find((plugin) => (plugin as { slug?: string }).slug === MCP_PLUGIN) as
      | { options?: McpPluginOptions }
      | undefined
  )?.options;

function auditMcpKeys(
  config: Config,
  opts: ResolvedOptions,
  withAudit: (collection: CollectionConfig) => CollectionConfig
) {
  const options = mcpOptionsOf(config);
  if (!options || opts.excludedCollections.has(MCP_KEYS_COLLECTION)) return;
  const override = options.overrideApiKeyCollection;
  options.overrideApiKeyCollection = (collection) =>
    withAudit(override ? override(collection) : collection);
}

function registerMcp(
  guard: Guard<AuditCapability>,
  config: Config,
  opts: ResolvedOptions,
  withAudit: (collection: CollectionConfig) => CollectionConfig
) {
  if (config.collections?.some((collection) => collection.slug === MCP_KEYS_COLLECTION)) {
    console.warn(
      `${LOG_PREFIX} The audit plugin runs after ${MCP_PLUGIN}, so it adds no MCP tool. Remove its higher "order": it audits the MCP API keys either way.`
    );
    return;
  }
  auditMcpKeys(config, opts, withAudit);
  guard.tool({
    name: "queryEvents",
    capability: "export",
    description:
      "Lists audit log events: who changed what, newest first, for a time range of at most 31 days. Read the audit-log skill first.",
    parameters: {
      from: z.string().max(MAX_FILTER_LENGTH).optional(),
      to: z.string().max(MAX_FILTER_LENGTH).optional(),
      collection: z.string().max(MAX_FILTER_LENGTH).optional(),
      userId: z.string().max(MAX_FILTER_LENGTH).optional(),
      action: z.enum(AUDIT_ACTIONS).optional(),
      limit: z.number().int().min(1).max(MCP_MAX_LIMIT).optional(),
      cursor: z.string().max(MAX_FILTER_LENGTH).optional(),
    },
    input: parseQueryEventsInput,
    handler: queryEvents(opts),
  });
  guard.skill(AUDIT_SKILL);
}

export const auditLogPlugin = createGuardedPlugin<AuditLogPluginOptions, AuditCapability>({
  name: GUARD_NAME,
  capabilities: ["export"],
  owns: (options) => ({
    collections: options.enabled === false ? [] : [options.slug ?? DEFAULT_SLUG],
  }),
  setup: ({ config, options, guard }) => {
    if (options.enabled === false) return config;
    const opts = normalizeOptions(options);

    const withAudit = (collection: CollectionConfig) =>
      withCollectionAudit(collection, opts, config.blocks);
    const collections = auditEach(config.collections, opts.excludedCollections, withAudit);
    const folders = auditFolders(config.folders, opts.excludedCollections, withAudit);
    const globals = auditEach(config.globals, opts.excludedGlobals, (global) =>
      withGlobalAudit(global, opts, config.blocks)
    );
    const auditCollection = guard.collection({
      ...buildAuditCollection(opts),
      locked: ["create", "update", "delete"],
    });
    registerExportEndpoint(guard, opts);
    registerMcp(guard, config, opts, withAudit);
    const jobs = withPurgeTask(config.jobs, opts);

    return {
      ...config,
      db: auditedWhenCreated(config.db, auditAdapter),
      collections: [...collections, auditCollection],
      globals,
      folders,
      custom: {
        ...config.custom,
        [CUSTOM_CONFIG_KEY]: {
          slug: opts.slug,
          recordIpAndUserAgent: opts.recordIpAndUserAgent,
          clientIp: opts.clientIp,
        },
        [SYSTEM_CONFIG_KEY]: guard.system,
      },
      hooks: {
        ...config.hooks,
        afterError: [...(config.hooks?.afterError ?? []), buildFailedLoginHook(opts)],
      },
      ...(jobs ? { jobs } : {}),
    };
  },
});
