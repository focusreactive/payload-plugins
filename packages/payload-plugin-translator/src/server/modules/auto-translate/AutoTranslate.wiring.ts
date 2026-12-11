import {
  AUTO_TRANSLATE_CUSTOM_KEY,
  getAutoTranslateConfig,
} from "../../../core/domain/auto-translate/index.js";
import { isObject } from "../../../core/kernel/utils/isObject.js";
import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import { managedDocumentsOf, managedSetOf } from "../../shared/payload/managedDocuments.js";
import { schemaKeyOf } from "../../shared/payload/schemaKeyOf.js";
import type { TaskRunnerFactory } from "../task-runner/index.js";
import type { ManagedDocument } from "../../shared/payload/ManagedDocuments.types.js";
import type { RunRecordStoreFactory } from "../runs/index.js";
import type {
  AutoTranslateDocument,
  AutoTranslateManagedConfig,
  AutoTranslateModule,
} from "./AutoTranslate.shapes.js";

import {
  makeCollectionPolicyResolver,
  normalizeAutoTranslateConfig,
} from "./AutoTranslate.policy.js";
import type { NormalizedAutoTranslatePolicy } from "./AutoTranslate.policy.js";
import {
  dropLocalesTheProjectDoesNotHave,
  refuseAnotherSource,
  warnAboutTheRemovedStrategy,
} from "./AutoTranslate.refusals.js";
import {
  injectAutoTranslateHook,
  makeAutoTranslateHook,
  propagateAutoTranslateCustom,
} from "./AutoTranslateEnqueue.hook.js";
import {
  injectAutoTranslateGlobalHook,
  makeAutoTranslateGlobalHook,
} from "./AutoTranslateGlobal.hook.js";

type ConfigEntry = { slug: string; custom?: Record<string, unknown> };

const NOOP: ConfigModifier = (config) => config;

function rawRuleOf(custom: Record<string, unknown> | undefined): Record<string, unknown> | null {
  const raw = custom?.[AUTO_TRANSLATE_CUSTOM_KEY];
  return isObject(raw) ? raw : null;
}

const documentOf = (entry: ManagedDocument<ConfigEntry, ConfigEntry>): AutoTranslateDocument => {
  return {
    kind: entry.kind,
    slug: entry.slug,
    key: schemaKeyOf(entry),
    rule: rawRuleOf(entry.config.custom),
  };
};

const slugsOfKind = (
  documents: readonly AutoTranslateDocument[],
  kind: AutoTranslateDocument["kind"]
) => {
  return new Set(documents.filter((document) => document.kind === kind).map(({ slug }) => slug));
};

/**
 * Turn the opt-in `withAutoTranslate` config (read from each listed collection's and global's
 * `custom`) into a self-contained {@link AutoTranslateModule} — mirrors `configureProvenance`. Builds the
 * policy map, keyed by the document's stored key, and the resolver once, then returns a
 * `configure(managed) → ConfigModifier` that injects a single best-effort `afterChange` hook onto every
 * enabled + managed collection and global. When nothing opted in, `configure` is a no-op.
 */
export function configureAutoTranslate(
  source: AutoTranslateManagedConfig,
  fingerprintOf: SourceFingerprinter,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory
): AutoTranslateModule {
  const listed = managedDocumentsOf(source, managedSetOf(source));
  warnAboutTheRemovedStrategy(listed.map(documentOf));

  const policies = new Map<string, NormalizedAutoTranslatePolicy>();
  for (const entry of listed) {
    const config = getAutoTranslateConfig(entry.config);
    if (config) policies.set(schemaKeyOf(entry), normalizeAutoTranslateConfig(config));
  }
  if (policies.size === 0) return { configure: () => NOOP };

  const deps = {
    resolvePolicy: makeCollectionPolicyResolver(policies),
    fingerprintOf,
    taskRunnerFactory,
    runRecordStoreFactory,
  };
  const collectionHook = makeAutoTranslateHook(deps);
  const globalHook = makeAutoTranslateGlobalHook(deps);

  return {
    configure: (managed): ConfigModifier => {
      return (config) => {
        const enabled = managedDocumentsOf(source, managed)
          .filter((entry) => policies.has(schemaKeyOf(entry)))
          .map(documentOf);
        const original = config.localization ? config.localization.defaultLocale : undefined;
        refuseAnotherSource(enabled, original);
        dropLocalesTheProjectDoesNotHave(config, original, enabled, policies);
        injectAutoTranslateHook(config, slugsOfKind(enabled, "collection"), collectionHook);
        injectAutoTranslateGlobalHook(config, slugsOfKind(enabled, "global"), globalHook);
        propagateAutoTranslateCustom(config, new Set(enabled.map(({ key }) => key)), policies);
        return config;
      };
    },
  };
}
