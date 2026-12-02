import type { CollectionConfig } from "payload";

import type { TranslatorAccess, TranslatorGuard } from "../../shared/access/index.js";
import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { TaskRunnerFactory } from "../task-runner/index.js";
import type { ProvenanceServiceFactory } from "../provenance/index.js";
import type { TranslatorSettings } from "../../../settings.js";

export type CollectionAdminSlot = "beforeDocumentControls" | "beforeListTable";

/**
 * The one bundle of config-time dependencies every translation surface / route / handler reads —
 * the single source of truth that {@link LevelContext}, `PluginConfigBuilderDeps`, `StalenessConfig`
 * and `TranslationRoutesDeps` all derive from (via `extends`/`Pick`), so a field can never drift
 * between them.
 */
export type TranslationContext = {
  readonly collections: CollectionConfig[];
  /** The plugin's resolved settings, relayed whole — see `src/settings.ts`. */
  readonly settings: TranslatorSettings;
  /** The project's gate for each translator capability. */
  readonly access: TranslatorAccess;
  readonly taskRunnerFactory: TaskRunnerFactory;
  /** Deep-cloned localized field schema per managed collection slug. */
  readonly schemaMap: CollectionSchemaMap;
  /** The configured translation backend (used by the synchronous field level). */
  readonly translationProvider: TranslationProvider;
  /** Builds a provenance service; absent when provenance is disabled (staleness then reports empty). */
  readonly provenanceServiceFactory?: ProvenanceServiceFactory;
};

/**
 * A composable translation surface (document / collection / field).
 *
 * Treat it as an **opaque value**: create one with `documentLevel()` /
 * `collectionLevel()` (and, later, `fieldLevel()`) and list it in
 * `translatorPlugin({ levels })`. It is produced only by those built-in
 * factories — not externally implementable yet, since {@link LevelContext} is
 * intentionally not exported. Opening it later (export `LevelContext`, drop the
 * `@internal` tag) is additive and non-breaking.
 *
 * @since 0.5.0
 */
export interface TranslationLevel {
  /**
   * Not a stable contract yet — produce via the level factories.
   * @internal
   */
  extend(ctx: LevelContext): void;
}

/**
 * Public-ready shape, kept internal until external levels are needed.
 *
 * A level contributes via these generic primitives; it never mutates the raw
 * Payload config. The plugin registers each route bundle once per key on apply.
 * @internal
 */
export interface LevelContext extends TranslationContext {
  /** Register a bundle of guarded endpoints. A key registered twice registers once. */
  addRoutes(key: string, register: (guard: TranslatorGuard) => void): void;
  /** Attach an admin component to a slot on every managed collection. */
  addCollectionComponent(
    slot: CollectionAdminSlot,
    make: (collection: CollectionConfig) => RawPayloadComponentExport
  ): void;
}
