import type { CollectionConfig, CollectionSlug, Field, StaticLabel } from "payload";

export interface PageTemplatesOptions {
  collections: CollectionSlug[];
  slug?: string;
  labels?: { singular: StaticLabel; plural: StaticLabel };
  overrides?: {
    fields?: (defaults: Field[]) => Field[];
    hooks?: CollectionConfig["hooks"];
    admin?: Partial<CollectionConfig["admin"]>;
  };
}

export interface CapturedField {
  path: string;
  localizedAt: number | null;
  blockSlugs: string[];
}

export type LocalizedRows = Record<string, unknown[]>;

export type PageTemplateContent = Record<string, unknown[] | LocalizedRows>;

export interface PageTemplatesClientConfig {
  slug: string;
  collections: Record<string, CapturedField[]>;
}

export const DEFAULT_PAGE_TEMPLATES_SLUG = "page-templates";
