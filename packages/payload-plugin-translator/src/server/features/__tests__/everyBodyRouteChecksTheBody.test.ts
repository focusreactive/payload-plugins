import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config, Endpoint, GlobalConfig, PayloadRequest } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../../../plugin.js";
import type { TaskRunnerProvider } from "../../modules/task-runner/index.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import { documentTranslation, fieldTranslation } from "../../../composition/modules/index.js";
import { everyoneInDocuments } from "../../modules/plugin-config/__tests__/bootWith.js";

const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };

const posts: CollectionConfig = {
  slug: "posts",
  fields: [{ name: "title", type: "text", localized: true }],
};

const header: GlobalConfig = { slug: "header", fields: [] };

const granting = { translate: () => true };

const runner: TaskRunnerProvider = {
  capabilities: { stop: true, run: true },
  create: () => ({
    enqueue: async () => [],
    stop: async (): Promise<void> => undefined,
    run: async () => ({ success: false, error: "not_found" }) as const,
  }),
  configure: () => (config) => config,
};

const registeredRoutes = async (): Promise<Endpoint[]> => {
  const options: TranslatorPluginConfig = {
    collections: [posts],
    globals: [header],
    translationProvider: provider,
    runner,
    access: granting,
    provenance: true,
    modules: [documentTranslation({ access: everyoneInDocuments }), fieldTranslation()],
    components: [],
  };

  const config = await translatorPlugin(options)({
    collections: [posts],
    globals: [header],
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  } as unknown as Config);

  return (config.endpoints ?? []) as Endpoint[];
};

const withHeaders = async (endpoint: Endpoint, headers: Record<string, string>) =>
  await endpoint.handler({
    headers: new Headers(headers),
    routeParams: { collection_slug: "posts", collection_id: "1", global_slug: "header" },
    searchParams: new URLSearchParams(),
    user: { id: "anna", collection: "users" },
    payload: {
      find: async () => ({ docs: [], totalDocs: 0 }),
      findByID: async () => null,
      logger: { error: vi.fn(), warn: vi.fn() },
    },
    json: async () => ({}),
  } as unknown as PayloadRequest);

const refusedAs = async (status: number, headers: Record<string, string>): Promise<string[]> => {
  const routes = await registeredRoutes();
  const answers = await Promise.all(
    routes.map(async (endpoint) => ({
      route: `${endpoint.method} ${endpoint.path}`,
      status: (await withHeaders(endpoint, headers)).status,
    }))
  );
  return answers.filter((answer) => answer.status === status).map((answer) => answer.route);
};

describe("a route that reads a body says so before anything reads it", () => {
  it("names the routes that refuse a request declaring no JSON", async () => {
    const refused = (await refusedAs(415, {})).sort();

    expect(
      refused,
      "a route that reads the body and does not check it would take whatever was posted"
    ).toEqual([
      "delete /translator/cancel",
      "post /translator/enqueue",
      "post /translator/enqueue-list",
      "post /translator/field",
      "post /translator/global/:global_slug/enqueue",
      "post /translator/global/:global_slug/field",
      "post /translator/global/:global_slug/stale/dismiss",
      "post /translator/stale/dismiss",
      "post /translator/view-documents/:collection_slug",
    ]);
  });

  it("refuses the same routes when the body is JSON but larger than one request may carry", async () => {
    const refused = (
      await refusedAs(413, { "content-type": "application/json", "content-length": "1000000" })
    ).sort();

    expect(refused).toEqual([
      "delete /translator/cancel",
      "post /translator/enqueue",
      "post /translator/enqueue-list",
      "post /translator/field",
      "post /translator/global/:global_slug/enqueue",
      "post /translator/global/:global_slug/field",
      "post /translator/global/:global_slug/stale/dismiss",
      "post /translator/stale/dismiss",
      "post /translator/view-documents/:collection_slug",
    ]);
  });
});
