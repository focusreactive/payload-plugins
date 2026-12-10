import {
  AUTO_TRANSLATE_CUSTOM_KEY,
  getAutoTranslateConfig,
} from "../../../core/domain/auto-translate/index.js";
import { TranslatorConfigError } from "../../../core/errors/index.js";
import { isObject } from "../../../core/kernel/utils/isObject.js";
import { Locales } from "../../../core/domain/locales/index.js";
import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import type { TaskRunnerFactory } from "../task-runner/index.js";
import type { RunRecordStoreFactory } from "../runs/index.js";
import type { AutoTranslateModule } from "./AutoTranslate.shapes.js";

import {
  filterPolicyToKnownLocales,
  makeCollectionPolicyResolver,
  normalizeAutoTranslateConfig,
} from "./AutoTranslate.policy.js";
import type { NormalizedAutoTranslatePolicy } from "./AutoTranslate.policy.js";
import {
  injectAutoTranslateHook,
  makeAutoTranslateHook,
  propagateAutoTranslateCustom,
} from "./AutoTranslateEnqueue.hook.js";

type ConfigurableCollection = { slug: string; custom?: Record<string, unknown> };

const NOOP: ConfigModifier = (config) => config;

function warnDroppedLocales(
  slug: string,
  filtered: ReturnType<typeof filterPolicyToKnownLocales>,
  knownLocales: Set<string>
): void {
  const known = [...knownLocales].join(", ");
  if (filtered.droppedTargets.length > 0) {
    console.warn(
      `[payload-plugin-translator] auto-translate on "${slug}": ignoring unknown target locale(s) ${filtered.droppedTargets.join(", ")} (configured locales: ${known}).`
    );
  }
}

function warnAboutTheOriginalInTargets(
  slug: string,
  filtered: ReturnType<typeof filterPolicyToKnownLocales>,
  original: string
): void {
  if (!filtered.droppedOriginal) return;
  console.warn(
    `[payload-plugin-translator] auto-translate on "${slug}": "${original}" is listed as a target but is the original locale (localization.defaultLocale), so it is skipped. If this list was written for a former original, check that it no longer names a locale whose text was written by hand.`
  );
}

/**
 * Refused, not ignored: a translation is measured against the text it was made from, so a second
 * source makes two locales read each other as behind forever, and ignoring it would translate
 * from a locale the host did not name.
 * See docs/DEPRECATIONS.md#auto-translate-source-locale-removed
 */
type RefuseAnotherSource = (slug: string, sourceLocaleAsWritten: unknown, original: string) => void;

const refuseAnotherSource: RefuseAnotherSource = (slug, sourceLocaleAsWritten, original) => {
  if (sourceLocaleAsWritten === undefined) return;
  if (sourceLocaleAsWritten === original) {
    console.warn(
      `[payload-plugin-translator] auto-translate on "${slug}": \`sourceLocale\` is no longer needed — auto-translate always translates from the original locale (localization.defaultLocale). Remove it.`
    );
    return;
  }
  throw new TranslatorConfigError(
    `[payload-plugin-translator] auto-translate on "${slug}" names \`sourceLocale: "${String(sourceLocaleAsWritten)}"\`, but translations are made from the original locale "${original}" (localization.defaultLocale) only. Remove \`sourceLocale\`, or make "${String(sourceLocaleAsWritten)}" the project's default locale.`
  );
};

function refuseCollectionsNamingAnotherSource(
  original: string | undefined,
  slugs: Set<string>,
  namedSources: Map<string, unknown>
): void {
  if (original === undefined) return;
  for (const slug of slugs) refuseAnotherSource(slug, namedSources.get(slug), original);
}

const asList = (locales: readonly string[]): string =>
  locales.length > 0 ? locales.join(", ") : "none";

function refuseACollectionLeftWithNoTarget(
  slug: string,
  written: NormalizedAutoTranslatePolicy,
  filtered: ReturnType<typeof filterPolicyToKnownLocales>,
  known: { locales: Set<string>; original: string }
): void {
  const theFilterEmptiedTheList =
    written.targets.length > 0 && filtered.policy.targets.length === 0;
  if (!theFilterEmptiedTheList) return;

  const reasons = [
    filtered.droppedTargets.length > 0 &&
      `not declared by this project: ${asList(filtered.droppedTargets)} (declared: ${asList([...known.locales])})`,
    filtered.droppedOriginal &&
      `"${known.original}" is the original locale (localization.defaultLocale), which is never a target`,
  ].filter((reason): reason is string => typeof reason === "string");

  throw new TranslatorConfigError(
    `[payload-plugin-translator] auto-translate on "${slug}" has no target locale left to ` +
      `translate into — ${reasons.join("; ")}. Give it a target the project declares other than ` +
      "the original, or drop `withAutoTranslate` from the collection."
  );
}

/**
 * A target the project does not declare would cost a paid provider call on every save, for text
 * the database then refuses to store.
 */
function dropLocalesTheProjectDoesNotHave(
  config: { localization?: Locales.LocalizationLike },
  original: string | undefined,
  slugs: Set<string>,
  policies: Map<string, NormalizedAutoTranslatePolicy>
): void {
  const knownLocales = Locales.knownCodes(config.localization);
  if (!knownLocales || original === undefined) {
    if (slugs.size > 0) {
      console.warn(
        "[payload-plugin-translator] auto-translate is configured but localization is disabled; no translations will be enqueued."
      );
    }
    return;
  }
  for (const slug of slugs) {
    const policy = policies.get(slug);
    if (!policy) continue;
    const filtered = filterPolicyToKnownLocales(policy, knownLocales, original);
    refuseACollectionLeftWithNoTarget(slug, policy, filtered, { locales: knownLocales, original });
    warnDroppedLocales(slug, filtered, knownLocales);
    warnAboutTheOriginalInTargets(slug, filtered, original);
    policies.set(slug, filtered.policy);
  }
}

function rawRuleOf(collection: ConfigurableCollection): Record<string, unknown> | null {
  const raw = collection.custom?.[AUTO_TRANSLATE_CUSTOM_KEY];
  return isObject(raw) ? raw : null;
}

function sourcesNamedIn(collections: ConfigurableCollection[]): Map<string, unknown> {
  const named = new Map<string, unknown>();
  for (const collection of collections) {
    const raw = rawRuleOf(collection);
    if (raw && "sourceLocale" in raw) named.set(collection.slug, raw.sourceLocale);
  }
  return named;
}

/**
 * A removed option must not become a silent no-op: `strategy: "skip_existing"` kept an automatic run
 * to the drifted leaves, and a run now covers the whole document — so a host that believes the
 * option still holds overwrites reviewed text on every source save.
 * See docs/DEPRECATIONS.md#the-strategy-leaves-the-run
 */
function warnAboutTheRemovedStrategy(collections: ConfigurableCollection[]): void {
  for (const collection of collections) {
    const raw = rawRuleOf(collection);
    if (!raw || !("strategy" in raw)) continue;

    console.warn(
      `[payload-plugin-translator] auto-translate on "${collection.slug}": \`strategy\` was removed and is ignored. An automatic run now translates the whole document — see docs/DEPRECATIONS.md#the-strategy-leaves-the-run.`
    );
  }
}

/**
 * Turn the opt-in `withAutoTranslate` config (read from each collection's `custom`) into a
 * self-contained {@link AutoTranslateModule} — mirrors `configureProvenance`. Builds the per-collection
 * policy map + resolver once, then returns a `configure(managedSlugs) → ConfigModifier` that injects a
 * single best-effort `afterChange` hook onto every enabled + managed collection. When no collection
 * opted in, `configure` is a no-op (no hook, no behaviour change).
 */
export function configureAutoTranslate(
  collections: ConfigurableCollection[],
  fingerprintOf: SourceFingerprinter,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory
): AutoTranslateModule {
  warnAboutTheRemovedStrategy(collections);
  const namedSources = sourcesNamedIn(collections);

  const policies = new Map<string, NormalizedAutoTranslatePolicy>();
  for (const collection of collections) {
    const config = getAutoTranslateConfig(collection);
    if (config) policies.set(collection.slug, normalizeAutoTranslateConfig(config));
  }
  if (policies.size === 0) return { configure: () => NOOP };

  const enabledSlugs = new Set(policies.keys());
  const resolvePolicy = makeCollectionPolicyResolver(policies);
  const hook = makeAutoTranslateHook({
    resolvePolicy,
    fingerprintOf,
    taskRunnerFactory,
    runRecordStoreFactory,
  });

  return {
    configure:
      (managed: Parameters<AutoTranslateModule["configure"]>[0]): ConfigModifier =>
      (config) => {
        const slugs = new Set([...enabledSlugs].filter((slug) => managed.collections.has(slug)));
        const original = config.localization ? config.localization.defaultLocale : undefined;
        refuseCollectionsNamingAnotherSource(original, slugs, namedSources);
        dropLocalesTheProjectDoesNotHave(config, original, slugs, policies);
        injectAutoTranslateHook(config, slugs, hook);
        propagateAutoTranslateCustom(config, slugs, policies);
        return config;
      },
  };
}
