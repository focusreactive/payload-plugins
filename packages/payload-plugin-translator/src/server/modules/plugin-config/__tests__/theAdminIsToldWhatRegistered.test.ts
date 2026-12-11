/*
 * Boots the plugin, as `everyRegisteredRouteIsGuarded.test.ts` does: the admin's config is read
 * off what the real modules registered, so only a real boot can show the two agree.
 */
import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config, Endpoint, PayloadRequest } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../../../../plugin.js";
import { withAutoTranslate } from "../../../../auto-translate-config.js";
import { CacheProviderExport } from "../../../../client/app/cache/CacheProvider.export.js";
import { createSyncRunner } from "../../task-runner/sync-runner/index.js";
import type { TaskRunnerProvider } from "../../task-runner/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import { deriveAbilities } from "../../../../types/wire/deriveAbilities.js";
import { ENDPOINTS, type EndpointName } from "../../../../types/wire/endpoints.js";
import type { TranslateKitConfig } from "../../../../types/wire/TranslateKitConfig.js";
import type { TranslationModule } from "../TranslationModule.interface.js";
import { everyoneInDocuments, requestBy } from "./bootWith.js";

const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };

const posts: CollectionConfig = {
  slug: "posts",
  fields: [{ name: "title", type: "text", localized: true }],
};

const canDoEverything: TaskRunnerProvider = {
  capabilities: { stop: true, run: true },
  create: () => ({
    enqueue: async () => [],
    stop: async (): Promise<void> => undefined,
    run: async () => ({ success: false, error: "not_found" }) as const,
  }),
  configure: () => (config) => config,
};

const boot = async (options: Partial<TranslatorPluginConfig> = {}, host: Partial<Config> = {}) => {
  const collections = options.collections ?? [posts];
  return await translatorPlugin({
    collections,
    translationProvider: provider,
    runner: canDoEverything,
    access: { translate: () => true },
    provenance: true,
    modules: [documentTranslation({ access: everyoneInDocuments }), fieldTranslation()],
    components: [],
    ...options,
  })({
    collections,
    localization: { defaultLocale: "en", locales: ["en", "de", "fr"] },
    ...host,
  } as unknown as Config);
};

const sourceOf = (config: Config) => {
  const exports = (config.admin?.components?.providers ?? []).filter(
    (entry): entry is CacheProviderExport => entry instanceof CacheProviderExport
  );
  expect(exports).toHaveLength(1);
  return exports[0].serverProps;
};

const adminConfigOf = (config: Config): Omit<TranslateKitConfig, "rights"> => {
  const { basePath, maxDocumentsPerRequest, collections, globals, registered } = sourceOf(config);
  return {
    basePath,
    maxDocumentsPerRequest,
    collections,
    globals,
    abilities: deriveAbilities(registered, basePath),
  };
};

const rightsOf = async (config: Config, req: PayloadRequest) => {
  const { translate, manageJobs } = sourceOf(config).rightGates;
  const holds = async (gate: typeof translate) => {
    return gate !== undefined && (await gate({ req, channel: "session" })) === true;
  };
  return { translate: await holds(translate), manageJobs: await holds(manageJobs) };
};

const ACTIONS = [
  "collectionStatus",
  "viewDocuments",
  "enqueue",
  "cancel",
  "runNow",
  "dismissStaleness",
  "translateField",
] as const satisfies readonly EndpointName[];

describe("the endpoint table names the routes the real modules register", () => {
  it.each(ACTIONS)("%s", async (name) => {
    const registered = ((await boot()).endpoints ?? []).map(
      (endpoint: Endpoint) => `${endpoint.method} ${endpoint.path}`
    );

    expect(registered).toContain(`${ENDPOINTS[name].method} /translator${ENDPOINTS[name].path}`);
  });
});

describe("the admin is told what this installation can do", () => {
  it("can do everything with both modules and provenance on a runner that can stop and run", async () => {
    expect(adminConfigOf(await boot()).abilities).toEqual({
      translate: true,
      cancel: true,
      runNow: true,
      staleness: true,
      translateField: true,
      listState: true,
    });
  });

  it("cannot cancel or run now on a runner that only accepts work", async () => {
    expect(adminConfigOf(await boot({ runner: createSyncRunner() })).abilities).toEqual({
      translate: true,
      cancel: false,
      runNow: false,
      staleness: true,
      translateField: true,
      listState: true,
    });
  });

  it("names every flag, false for what nothing registered", async () => {
    expect(adminConfigOf(await boot({ modules: [], provenance: false })).abilities).toEqual({
      translate: false,
      cancel: false,
      runNow: false,
      staleness: false,
      translateField: false,
      listState: false,
    });
  });

  it("takes away what a host endpoint already answers, and keeps the rest", async () => {
    const abilities = adminConfigOf(
      await boot(
        {},
        {
          endpoints: [
            { method: "post", path: "/translator/:rest*", handler: () => new Response() },
          ],
        }
      )
    ).abilities;

    expect(abilities).toMatchObject({ translate: false, staleness: false, listState: true });
  });

  it("carries the base path the routes were registered under", async () => {
    const config = adminConfigOf(await boot({ basePath: "/i18n" }));

    expect(config.basePath).toBe("/i18n");
    expect(config.abilities.translate).toBe(true);
  });
});

describe("the admin is told how many documents one request may name", () => {
  it("carries the default limit when the host sets none", async () => {
    expect(adminConfigOf(await boot()).maxDocumentsPerRequest).toBe(500);
  });

  it("carries the host's own limit", async () => {
    expect(adminConfigOf(await boot({ maxDocumentsPerRequest: 25 })).maxDocumentsPerRequest).toBe(
      25
    );
  });
});

describe("the admin is told each managed collection's auto-translate source and targets", () => {
  const pages: CollectionConfig = { slug: "pages", fields: posts.fields };

  it("lists the targets without the source and without a locale the project does not have", async () => {
    const config = await boot({
      collections: [withAutoTranslate(posts, { targets: ["en", "de", "de", "xx"] }), pages],
    });

    expect(adminConfigOf(config).collections).toEqual({
      posts: { autoTranslate: { source: "en", targets: ["de"] } },
      pages: { autoTranslate: null },
    });
  });

  it("leaves out a collection the plugin does not manage", async () => {
    const unmanaged: CollectionConfig = { slug: "users", fields: [] };
    const config = await boot({}, { collections: [posts, unmanaged] });

    expect(Object.keys(adminConfigOf(config).collections)).toEqual(["posts"]);
  });
});

describe("a route the host already has stays the host's", () => {
  it("leaves a route the host already has to the host", async () => {
    const own: Endpoint = { method: "post", path: "/translator/enqueue", handler: vi.fn() };

    const config = await boot({}, { endpoints: [own] });

    const enqueues = (config.endpoints ?? []).filter(
      (endpoint) => endpoint.method === "post" && endpoint.path === "/translator/enqueue"
    );
    expect(enqueues).toEqual([own]);
  });
});

describe("the admin is told what the signed-in user may do", () => {
  const anna = requestBy({ id: "anna", collection: "users", _strategy: "local-jwt" });
  const bob = requestBy({ id: "bob", collection: "users", _strategy: "local-jwt" });
  const onlyAnna = ({ req }: { req: PayloadRequest }) => req.user?.id === "anna";

  it("asks the gates the routes ask, so each flag follows the user", async () => {
    const config = await boot({
      access: { translate: onlyAnna },
      modules: [
        documentTranslation({ access: { ...everyoneInDocuments, manageJobs: onlyAnna } }),
        fieldTranslation(),
      ],
    });

    expect(await rightsOf(config, anna)).toEqual({ translate: true, manageJobs: true });
    expect(await rightsOf(config, bob)).toEqual({ translate: false, manageJobs: false });
  });

  it("tells a user holding translate but not manageJobs exactly that", async () => {
    const config = await boot({
      modules: [
        documentTranslation({ access: { ...everyoneInDocuments, manageJobs: () => false } }),
        fieldTranslation(),
      ],
    });

    expect(await rightsOf(config, anna)).toEqual({ translate: true, manageJobs: false });
  });

  it("boots for a host that replaced documentTranslation and reads manageJobs as false", async () => {
    const hostsOwn: TranslationModule = { name: "host-documents", setup: () => undefined };

    const config = await boot({ modules: [hostsOwn, fieldTranslation()] });

    expect(sourceOf(config).rightGates.manageJobs).toBeUndefined();
    expect(await rightsOf(config, anna)).toEqual({ translate: true, manageJobs: false });
  });
});
