import { vi } from "vitest";
import type { CollectionConfig, Config, Endpoint, PayloadRequest } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../../../../plugin.js";
import type { TaskRunnerProvider } from "../../task-runner/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { DocumentTranslationAccess } from "../../../../types/DocumentTranslationAccess.types.js";
import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";

export const posts: CollectionConfig = {
  slug: "posts",
  fields: [{ name: "title", type: "text", localized: true }],
};

export const everyone: TranslatorAccess = { translate: () => true };

export const everyoneInDocuments: DocumentTranslationAccess = {
  translateInBulk: () => true,
  publish: () => true,
  manageJobs: () => true,
};

export function fromJavaScript<Wanted>(value: unknown): Wanted {
  return value as Wanted;
}

const runner: TaskRunnerProvider = {
  capabilities: { stop: true, run: true, retry: true },
  create: () => ({
    enqueue: async () => [],
    stop: async (): Promise<void> => undefined,
    run: async () => ({ success: false, error: "not_found" }) as const,
    retry: async () => [],
  }),
  configure: () => (config) => config,
};

type Boot = Partial<TranslatorPluginConfig> & {
  host?: Partial<Config>;
  documentAccess?: DocumentTranslationAccess;
};

export async function boot({
  host,
  documentAccess = everyoneInDocuments,
  ...options
}: Boot = {}): Promise<Config> {
  const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };
  const pluginOptions: TranslatorPluginConfig = {
    collections: [posts],
    translationProvider: provider,
    runner,
    access: everyone,
    modules: [documentTranslation({ access: documentAccess }), fieldTranslation()],
    components: [],
    ...options,
  };
  return await translatorPlugin(pluginOptions)({
    collections: [posts],
    localization: { defaultLocale: "en", locales: ["en", "de"] },
    ...host,
  } as unknown as Config);
}

export const endpointsOf = (config: Config): Endpoint[] => (config.endpoints ?? []) as Endpoint[];

export const find = (config: Config, method: string, path: string): Endpoint | undefined =>
  endpointsOf(config).find((endpoint) => endpoint.method === method && endpoint.path === path);

export const requestBy = (user: Record<string, unknown> | null): PayloadRequest =>
  ({ headers: new Headers(), user, payload: {} }) as unknown as PayloadRequest;
