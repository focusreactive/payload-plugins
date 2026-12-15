import type { CollectionConfig, Config } from "payload";

import type { ComponentContext } from "../ComponentContext.interface";
import type { TranslationComponent } from "../TranslationComponent.interface";
import type { GuardedTargetSource } from "../../../../types/GuardedTargetSource.types";

import { boot } from "./bootWith";

export const RIGHT = { module: "translator", right: "translate" } as const;

export const freshCollection = (slug = "posts"): CollectionConfig => ({
  slug,
  fields: [{ name: "title", type: "text", localized: true }],
});

export const component = (
  attach: (ctx: ComponentContext) => void,
  needs?: readonly string[]
): TranslationComponent => ({ attach, ...(needs ? { needs } : {}) });

export const bootComponents = async (
  components: TranslationComponent[],
  options: Parameters<typeof boot>[0] = {}
): Promise<{ config: Config; posts: CollectionConfig; other: CollectionConfig }> => {
  const posts = freshCollection("posts");
  const other = freshCollection("other");
  const config = await boot({
    collections: [posts],
    components,
    ...options,
    host: { collections: [posts, other], ...options.host },
  });
  return { config, posts, other };
};

type Admin = {
  components?: {
    beforeListTable?: { path: string; serverProps: GuardedTargetSource }[];
    edit?: { beforeDocumentControls?: { path: string; serverProps: GuardedTargetSource }[] };
  };
};

export const adminOf = (collection: CollectionConfig): Admin => (collection.admin ?? {}) as Admin;
export const listSlot = (collection: CollectionConfig) =>
  adminOf(collection).components?.beforeListTable ?? [];
export const editSlot = (collection: CollectionConfig) =>
  adminOf(collection).components?.edit?.beforeDocumentControls ?? [];
