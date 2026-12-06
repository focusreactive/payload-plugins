import type { CollectionSlug } from "payload";

import type { World } from "../../../core/domain/world/index.js";
import type { AutoTranslateConfig } from "../../../core/domain/auto-translate/index.js";
import { Locales } from "../../../core/domain/locales/index.js";
import { DEFAULT_LIST_POLICY } from "../../../core/domain/row-pairing/index.js";
import type { TaskInput } from "../task-runner/types.js";

export type NormalizedAutoTranslatePolicy = {
  targets: string[];
  debounceMs: number;
};

export type AutoTranslatePolicyResolver = (
  collectionSlug: string
) => NormalizedAutoTranslatePolicy | null;

export function normalizeAutoTranslateConfig(
  config: AutoTranslateConfig
): NormalizedAutoTranslatePolicy {
  return {
    targets: Locales.dedupe(config.targets),
    debounceMs: config.debounceMs ?? 0,
  };
}

type PolicyLocaleFilter = {
  policy: NormalizedAutoTranslatePolicy;
  droppedTargets: string[];
  droppedOriginal: boolean;
};

export function filterPolicyToKnownLocales(
  policy: NormalizedAutoTranslatePolicy,
  knownLocales: Set<string>,
  original: string
): PolicyLocaleFilter {
  const { targets, droppedUnknown, droppedSource } = Locales.resolveTargets({
    target_lng: policy.targets,
    source_lng: original,
    knownLocales,
  });
  return {
    policy: { ...policy, targets },
    droppedTargets: droppedUnknown,
    droppedOriginal: droppedSource,
  };
}

export function makeCollectionPolicyResolver(
  policies: Map<string, NormalizedAutoTranslatePolicy>
): AutoTranslatePolicyResolver {
  return (collectionSlug) => policies.get(collectionSlug) ?? null;
}

export function passesPublishGate(doc: Record<string, unknown>, world: World<unknown>): boolean {
  if (world.kind === "single-layer") return true;
  return doc._status === "published";
}

export function buildAutoTranslateTasks(args: {
  policy: NormalizedAutoTranslatePolicy;
  collectionSlug: CollectionSlug;
  documentId: string;
  sourceLocale: string;
  doc: Record<string, unknown>;
  world: World<unknown>;
  now: number;
}): TaskInput[] {
  const { policy, collectionSlug, documentId, sourceLocale, doc, world, now } = args;
  const publishOnTranslation = passesPublishGate(doc, world);
  const waitUntil = policy.debounceMs > 0 ? new Date(now + policy.debounceMs) : undefined;
  return Locales.excludeSource(policy.targets, sourceLocale).kept.map((target) => ({
    collectionSlug,
    collectionId: documentId,
    sourceLng: sourceLocale,
    targetLng: target,
    publishOnTranslation,
    lists: DEFAULT_LIST_POLICY,
    waitUntil,
  }));
}
