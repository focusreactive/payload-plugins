import {
  createGuardedPlugin,
  type Guard,
  type GuardedPluginOptions,
} from "@focus-reactive/payload-plugin-guard";
import type { CollectionConfig, Config, GlobalConfig, Plugin } from "payload";
import { baseCollection } from "./collection";
import { baseReadsCollection } from "./collection/commentReads";
import {
  deleteCommentReads,
  deleteDocumentComments,
  deleteUserCommentReads,
} from "./collection/hooks/cascadeDeletes";
import { COMMENT_READS_COLLECTION_SLUG, DEFAULT_COLLECTION_SLUG, GUARD_NAME } from "./constants";
import { registerEndpoints } from "./endpoints";
import { registerTools } from "./mcp/tools";
import { type CommentsServer, commentsServer } from "./services/context";
import type { CommentsCapability, CommentsPluginConfig } from "./types";
import { getComponentPath } from "./utils/path/getComponentPath";
import { injectFieldCommentComponents } from "./utils/config/injectFieldCommentComponents";
import { mergeTranslations } from "./utils/config/mergeTranslations";

type Options = GuardedPluginOptions<CommentsPluginConfig, CommentsCapability>;

const checkTargets = (config: Config, server: CommentsServer) => {
  const problems = [
    ...[...server.collections]
      .filter((slug) => !config.collections?.some((collection) => collection.slug === slug))
      .map((slug) => `the collection "${slug}" is not in the config`),
    ...[...server.globals]
      .filter((slug) => !config.globals?.some((global) => global.slug === slug))
      .map((slug) => `the global "${slug}" is not in the config`),
    ...(server.tenancy &&
    !config.collections?.some((collection) => collection.slug === server.tenancy?.tenantsSlug)
      ? [`the tenants collection "${server.tenancy.tenantsSlug}" is not in the config`]
      : []),
  ];
  for (const owned of [DEFAULT_COLLECTION_SLUG, COMMENT_READS_COLLECTION_SLUG]) {
    if (server.collections.has(owned)) {
      problems.push(`the plugin's own collection "${owned}" cannot carry comments`);
    }
  }
  if (server.collections.size + server.globals.size === 0) {
    problems.push('"collections" or "globals" must name at least one target');
  }
  if (problems.length > 0) {
    throw new Error(`[${GUARD_NAME}] ${problems.join("; ")}`);
  }
};

const ownedCollections = (
  guard: Guard<CommentsCapability>,
  server: CommentsServer,
  options: Options,
  comments = baseCollection(server.usersSlug, server.tenancy?.tenantsSlug ?? null)
) => [
  guard.collection({
    ...comments,
    hooks: { beforeDelete: [guard.hook(deleteCommentReads)] },
    locked: ["create", "read", "update", "delete"],
    overrides: options.overrides && {
      ...options.overrides,
      admin: { ...comments.admin, ...options.overrides.admin },
    },
  }),
  guard.collection({
    ...baseReadsCollection(server.usersSlug),
    locked: ["create", "read", "update", "delete"],
  }),
];

const withComments = (
  guard: Guard<CommentsCapability>,
  server: CommentsServer,
  collection: CollectionConfig
): CollectionConfig => {
  const isTarget = server.collections.has(collection.slug);
  const isUsers = collection.slug === server.usersSlug;
  if (!(isTarget || isUsers)) return collection;
  const patched = isTarget ? injectFieldCommentComponents(collection) : collection;
  return {
    ...patched,
    hooks: {
      ...patched.hooks,
      ...(isUsers && {
        beforeDelete: [...(patched.hooks?.beforeDelete ?? []), guard.hook(deleteUserCommentReads)],
      }),
      ...(isTarget && {
        afterDelete: [...(patched.hooks?.afterDelete ?? []), guard.hook(deleteDocumentComments)],
      }),
    },
  };
};

const withGlobalComments = (server: CommentsServer, global: GlobalConfig) =>
  server.globals.has(global.slug) ? injectFieldCommentComponents(global) : global;

export const commentsPlugin: (options: Options) => Plugin = createGuardedPlugin<
  CommentsPluginConfig,
  CommentsCapability
>({
  name: GUARD_NAME,
  capabilities: ["view", "comment", "resolve", "moderate"],
  owns: () => ({ collections: [DEFAULT_COLLECTION_SLUG, COMMENT_READS_COLLECTION_SLUG] }),
  manages: (options) => [
    ...options.collections.map((entry) => entry.slug),
    ...(options.globals ?? []),
  ],
  reads: (_options, config) => [config.admin.user],
  setup: ({ config, options, guard }) => {
    const server = commentsServer(config, options, guard.system);
    const collections = [
      ...(config.collections ?? []),
      ...ownedCollections(guard, server, options),
    ];
    if (options.enabled === false) {
      return { ...config, collections };
    }
    checkTargets(config, server);
    registerEndpoints(guard, server);
    registerTools(guard, server);

    return {
      ...config,
      i18n: {
        ...config.i18n,
        translations: mergeTranslations(
          (config.i18n?.translations as Record<string, object> | undefined) ?? {},
          options.translations ?? {}
        ),
      },
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          providers: [
            ...(config.admin?.components?.providers ?? []),
            getComponentPath("providers/CommentsProviderWrapper", "CommentsProviderWrapper"),
          ],
          actions: [
            ...(config.admin?.components?.actions ?? []),
            getComponentPath("components/CommentsHeaderButton", "CommentsHeaderButton"),
          ],
        },
        custom: {
          ...config.admin?.custom,
          commentsPlugin: {
            collections: [...server.collections],
            globals: [...server.globals],
            documentTitleFields: Object.fromEntries(server.titleFields),
            usernameFieldPath: server.usernameFieldPath,
          },
        },
      },
      collections: collections.map((collection) => withComments(guard, server, collection)),
      globals: (config.globals ?? []).map((global) => withGlobalComments(server, global)),
    };
  },
});
