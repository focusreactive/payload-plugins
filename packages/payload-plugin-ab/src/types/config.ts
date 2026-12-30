import type { Gate } from "@focus-reactive/payload-plugin-guard";

export interface ManifestReader<TVariantData extends object = object> {
  /** Reads the variants of one manifest key. Runs in the Next.js middleware, so it must be edge-compatible. */
  read(path: string): Promise<TVariantData[] | null>;
}

/** Keeps the manifest in a Payload global that the plugin creates, owns and writes. */
export interface PayloadGlobalStorage<
  TVariantData extends object = object,
> extends ManifestReader<TVariantData> {
  globalSlug: string;
  write?: never;
  clear?: never;
}

/** Keeps the manifest outside Payload; the plugin calls `write` and `clear` on the server. */
export interface ExternalStorage<
  TVariantData extends object = object,
> extends ManifestReader<TVariantData> {
  globalSlug?: never;
  write(path: string, variants: TVariantData[]): Promise<void>;
  clear(path: string): Promise<void>;
}

export type StorageAdapter<TVariantData extends object = object> =
  | PayloadGlobalStorage<TVariantData>
  | ExternalStorage<TVariantData>;

export interface CollectionABConfig<TVariantData extends object = object> {
  /**
   * Name of the top-level field that holds the slug.
   * It may sit inside a row, a collapsible, an unnamed group or an unnamed tab.
   * The variant's slug becomes `{slug}--{random}`.
   * Default: 'slug'
   */
  slugField?: string;
  /**
   * Optional dot-notation path to the tenant field.
   * A variant always has the same tenant as its parent; a write that would break that is refused.
   */
  tenantField?: string;
  /**
   * Optional dot-notation path to a human-readable title field on the document,
   * used as the variant display name in analytics surfaces. Falls back to the
   * variant slug when unset or empty.
   */
  nameField?: string;
  /**
   * Maps a document (depth 0) to the URL path used as the manifest key.
   * Return null to skip writing the manifest for that document.
   * Called once per locale when localization is enabled.
   */
  generatePath: (args: {
    doc: Record<string, unknown>;
    locale: string | undefined;
  }) => string | null;
  /**
   * Builds the data stored per variant in the manifest, which anyone can read.
   * Documents are passed at depth 0.
   * When omitted: { bucket: variantSlug, rewritePath: generatePath(variantDoc), passPercentage }
   */
  generateVariantData?: (args: {
    doc: Record<string, unknown>;
    variantDoc: Record<string, unknown>;
    locale: string | undefined;
  }) => TVariantData;
}

export interface AbTestingPluginConfig<TVariantData extends object = object> {
  /** When false, only the plugin's own collection and global are registered. Default: true */
  enabled?: boolean;
  /** If true, the manifest global and the experiments collection are visible in the admin panel. Default: false */
  debug?: boolean;
  /** Map of parent collection slug => A/B config for that collection. */
  collections: Record<string, CollectionABConfig<TVariantData>>;
  /** Storage adapter instance. */
  storage: StorageAdapter<TVariantData>;
  /**
   * Slug for the plugin-owned collection that records each experiment's `startedAt`.
   * Default: 'ab-experiments'. Must match the analytics plugin's `ab.experimentsCollectionSlug` if overridden.
   */
  experimentsCollectionSlug?: string;
}

export type AbCapability = "createVariant" | "splitTraffic";

export type AbAccess = Record<AbCapability, Gate>;
