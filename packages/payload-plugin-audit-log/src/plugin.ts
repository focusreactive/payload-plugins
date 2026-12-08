import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";
import type { BaseDatabaseAdapter, CollectionConfig, Config, Payload } from "payload";
import { buildAuditCollection } from "./collection/auditCollection";
import {
  type AuditCapability,
  CUSTOM_CONFIG_KEY,
  DEFAULT_FOLDERS_SLUG,
  SYSTEM_CONFIG_KEY,
  DEFAULT_SLUG,
  GUARD_NAME,
} from "./constants";
import { deferAuditWritesToCommit } from "./core/failOpenInsert";
import { captureMainGlobals } from "./db/mainGlobalCapture";
import { captureWrittenDocs } from "./db/writtenDocCapture";
import { registerExportEndpoint } from "./export/exportEndpoint";
import { withCollectionAudit } from "./hooks/collectionHooks";
import { buildFailedLoginHook } from "./hooks/failedLoginHook";
import { withGlobalAudit } from "./hooks/globalHooks";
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
