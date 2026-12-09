import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";
import type { Config } from "payload";
import { setPluginConfig } from "./config";
import {
  DEFAULT_LOCALES,
  GUARD_NAME,
  KEYPHRASES_COLLECTION_SLUG,
  PLUGIN_NAME,
  SEO_CAPABILITIES,
} from "./constants";
import { registerAnalysisTool } from "./server/analysis/tool";
import { registerGenerateEndpoint } from "./server/generate/endpoint";
import { registerGenerateTool } from "./server/generate/tool";
import { SEO_SKILL } from "./server/mcp/skill";
import { resolveApiKey } from "./server/generate/apiKey";
import { withKeyphraseIndex } from "./server/keyphrases/withKeyphraseIndex";
import type {
  SeoCapability,
  SeoCollectionConfig,
  SeoPluginConfig,
  SeoPluginOptions,
} from "./types/config";
import { isKeyphraseIndexEnabled } from "./utils/config/isKeyphraseIndexEnabled";
import { overrideAdmin } from "./utils/config/overrideAdmin";
import { resolveThresholds } from "./utils/config/resolveThresholds";
import { mergeTranslations } from "./utils/config/mergeTranslations";
import { buildTranslations } from "./translations";

const PREFIX = `[${PLUGIN_NAME}]`;

const hasContentPath = (collection: SeoCollectionConfig) =>
  typeof collection.extractContentPath === "string" && collection.extractContentPath.trim() !== "";

const activeCollections = (options: SeoPluginOptions): SeoCollectionConfig[] =>
  options.disabled ? [] : (options.collections ?? []).filter(hasContentPath);

const indexesKeyphrases = (options: SeoPluginOptions) =>
  activeCollections(options).length > 0 && isKeyphraseIndexEnabled(options);

function warnAboutSkipped(options: SeoPluginOptions): void {
  if (options.disabled) return;

  if (!options.collections?.length) {
    console.warn(
      `${PREFIX} Disabled: config.collections must list at least one collection slug. Plugin not registered.`
    );
    return;
  }

  for (const collection of options.collections.filter((c) => !hasContentPath(c))) {
    console.warn(
      `${PREFIX} Collection "${collection.slug}" is missing a required extractContentPath; SEO analysis disabled for it.`
    );
  }

  if (activeCollections(options).length === 0) {
    console.warn(
      `${PREFIX} Disabled: no collection has a valid extractContentPath. Plugin not registered.`
    );
  }
}

export const seoPlugin = createGuardedPlugin<SeoPluginConfig, SeoCapability>({
  name: GUARD_NAME,
  capabilities: SEO_CAPABILITIES,
  owns: (options) => ({
    collections: indexesKeyphrases(options) ? [KEYPHRASES_COLLECTION_SLUG] : [],
  }),
  manages: (options) => activeCollections(options).map((c) => c.slug),
  setup: ({ config: incoming, options, guard }): Config => {
    warnAboutSkipped(options);
    const collections = activeCollections(options);
    if (collections.length === 0) return incoming;

    const effective: SeoPluginOptions = { ...options, collections };
    const thresholds = resolveThresholds(effective.thresholds);
    setPluginConfig(effective, thresholds);

    const apiKey = resolveApiKey(effective.generation);
    if (apiKey) {
      registerGenerateEndpoint(guard, effective, apiKey);
      registerGenerateTool(guard, effective, apiKey);
    }

    const scope = {
      collections: collections.map((c) => c.slug),
      locales: effective.supportedLocales ?? DEFAULT_LOCALES,
    };
    registerAnalysisTool(guard, effective, scope, indexesKeyphrases(effective));
    guard.skill(SEO_SKILL);

    const merged = mergeTranslations(
      (incoming.i18n?.translations as never) ?? {},
      buildTranslations(effective.translations)
    );
    const config = overrideAdmin(
      { ...incoming, i18n: { ...incoming.i18n, translations: merged as never } },
      effective,
      thresholds
    );

    if (!indexesKeyphrases(effective)) return config;

    return withKeyphraseIndex(config, effective, scope, guard);
  },
});
