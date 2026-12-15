import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config, Endpoint, GlobalConfig, PayloadRequest } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../../../../plugin.js";
import { createSyncRunner } from "../../../modules/task-runner/sync-runner/index.js";
import type { TaskRunnerProvider } from "../../../modules/task-runner/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { DocumentTranslationAccess } from "../../../../types/DocumentTranslationAccess.types.js";
import type { TranslatorAccess } from "../types.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import type { TranslationModule } from "../../../modules/plugin-config/TranslationModule.interface.js";

const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };

const posts: CollectionConfig = {
  slug: "posts",
  fields: [{ name: "title", type: "text", localized: true }],
};

const header: GlobalConfig = { slug: "header", fields: [] };

type Guards = { access: TranslatorAccess; documentAccess: DocumentTranslationAccess };

const refusing: Guards = {
  access: { translate: vi.fn().mockReturnValue(false) },
  documentAccess: {
    translateInBulk: vi.fn().mockReturnValue(false),
    publish: vi.fn().mockReturnValue(false),
    manageJobs: vi.fn().mockReturnValue(false),
  },
};

const refusedByItsOwnRight = vi.fn().mockReturnValue(false);
const audit: TranslationModule = {
  name: "audit",
  rights: { exportAudit: refusedByItsOwnRight },
  setup: (ctx) =>
    ctx.addRoute({
      method: "get",
      path: "/export",
      right: { module: "audit", right: "exportAudit" },
      handler: async () => Response.json({}),
    }),
};

const canDoEverything: TaskRunnerProvider = {
  capabilities: { stop: true, run: true, retry: true },
  create: () => ({
    enqueue: async () => [],
    stop: async (): Promise<void> => undefined,
    run: async () => ({ success: false, error: "not_found" }) as const,
    retry: async () => [],
  }),
  configure: () => (config) => config,
};

const registeredRoutes = async (
  guards: Guards = refusing,
  runner: TaskRunnerProvider = canDoEverything,
  handWritten: TranslationModule = audit
): Promise<Endpoint[]> => {
  const options: TranslatorPluginConfig = {
    collections: [posts],
    globals: [header],
    translationProvider: provider,
    runner,
    access: guards.access,
    provenance: true,
    modules: [
      documentTranslation({ access: guards.documentAccess }),
      fieldTranslation(),
      handWritten,
    ],
    components: [],
  };

  const config = await translatorPlugin(options)({
    collections: [posts],
    globals: [header],
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  } as unknown as Config);

  return (config.endpoints ?? []) as Endpoint[];
};

const anonymously = async (endpoint: Endpoint): Promise<Response> =>
  await endpoint.handler({
    headers: new Headers(),
    user: { id: "anna", collection: "users" },
    payload: {},
  } as unknown as PayloadRequest);

describe("every route the plugin registers is behind the guard", () => {
  it("registers the routes composed in all three places", async () => {
    const paths = (await registeredRoutes()).map((e) => e.path).sort();

    expect(paths).toEqual([
      "/translator/audit/export",
      "/translator/cancel",
      "/translator/collection/:collection_slug",
      "/translator/document-state/:collection_slug/:collection_id",
      "/translator/document/:collection_slug/:collection_id",
      "/translator/enqueue",
      "/translator/enqueue-list",
      "/translator/field",
      "/translator/global/:global_slug/cancel",
      "/translator/global/:global_slug/document",
      "/translator/global/:global_slug/document-state",
      "/translator/global/:global_slug/enqueue",
      "/translator/global/:global_slug/field",
      "/translator/global/:global_slug/retry",
      "/translator/global/:global_slug/run",
      "/translator/global/:global_slug/stale",
      "/translator/global/:global_slug/stale/dismiss",
      "/translator/list-state/:collection_slug",
      "/translator/retry/:collection_slug",
      "/translator/retry/:collection_slug/:collection_id",
      "/translator/run/:collection_slug/:collection_id",
      "/translator/stale/:collection_slug/:collection_id",
      "/translator/stale/dismiss",
      "/translator/view-documents/:collection_slug",
    ]);
  });

  it("leaves out the routes a runner that only accepts work cannot serve", async () => {
    const paths = (await registeredRoutes(refusing, createSyncRunner())).map((e) => e.path).sort();

    expect(
      paths,
      "a route with nothing behind it would answer 404 from the control that called it"
    ).toEqual([
      "/translator/audit/export",
      "/translator/collection/:collection_slug",
      "/translator/document-state/:collection_slug/:collection_id",
      "/translator/document/:collection_slug/:collection_id",
      "/translator/enqueue",
      "/translator/enqueue-list",
      "/translator/field",
      "/translator/global/:global_slug/document",
      "/translator/global/:global_slug/document-state",
      "/translator/global/:global_slug/enqueue",
      "/translator/global/:global_slug/field",
      "/translator/global/:global_slug/stale",
      "/translator/global/:global_slug/stale/dismiss",
      "/translator/list-state/:collection_slug",
      "/translator/stale/:collection_slug/:collection_id",
      "/translator/stale/dismiss",
      "/translator/view-documents/:collection_slug",
    ]);
  });

  it("keeps the status routes, which rest on the plugin's own record rather than the runner", async () => {
    const paths = (await registeredRoutes(refusing, createSyncRunner())).map((e) => e.path);

    expect(paths).toContain("/translator/document/:collection_slug/:collection_id");
    expect(paths).toContain("/translator/collection/:collection_slug");
  });

  it("refuses every one of them when the guard says no", async () => {
    const routes = await registeredRoutes();

    const statuses = await Promise.all(
      routes.map(
        async (endpoint) =>
          `${endpoint.method} ${endpoint.path}: ${(await anonymously(endpoint)).status}`
      )
    );

    expect(statuses.filter((s) => !s.endsWith(": 403"))).toEqual([]);
  });
});

describe("a navigation a guard asks for is not swallowed", () => {
  const navigating = Object.assign(new Error("NEXT_REDIRECT"), {
    digest: "NEXT_REDIRECT;push;/login;307;",
  });
  const refuseByNavigating = () => {
    throw navigating;
  };
  const navigatingGuard: Guards = {
    access: { translate: refuseByNavigating },
    documentAccess: {
      translateInBulk: refuseByNavigating,
      publish: refuseByNavigating,
      manageJobs: refuseByNavigating,
    },
  };
  const navigatingAudit: TranslationModule = {
    ...audit,
    rights: { exportAudit: refuseByNavigating },
  };

  it("reaches the framework from every registered route", async () => {
    const routes = await registeredRoutes(navigatingGuard, canDoEverything, navigatingAudit);

    const swallowed = [];
    for (const endpoint of routes) {
      const outcome = await anonymously(endpoint)
        .then((response) => `${endpoint.method} ${endpoint.path}: answered ${response.status}`)
        .catch(() => null);
      if (outcome !== null) swallowed.push(outcome);
    }

    expect(swallowed).toEqual([]);
  });
});
