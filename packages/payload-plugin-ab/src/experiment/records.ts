import type { CollectionSlug, TypedLocale, Where } from "payload";

import { type AbSystem, type ExperimentContext, experimentsSlugOf } from "./context";

export type Doc = Record<string, unknown>;
export type Id = number | string;

export interface ExperimentRecord {
  id: Id;
  manifestKey: string;
  parentDocId: string;
  parentCollection: string;
  locale?: string | null;
}

export const findAll = async (
  system: AbSystem,
  collection: CollectionSlug,
  where: Where,
  { locale, trash = false }: { locale?: string; trash?: boolean } = {}
): Promise<Doc[]> => {
  const { docs } = await system.find({
    collection,
    where,
    depth: 0,
    draft: false,
    trash,
    pagination: false,
    ...(locale ? { locale: locale as TypedLocale } : {}),
  });
  return docs as unknown as Doc[];
};

export const recordsOf = async (ctx: ExperimentContext, system: AbSystem, parentId: Id) =>
  (await findAll(system, experimentsSlugOf(ctx.options), {
    and: [
      { parentDocId: { equals: String(parentId) } },
      { parentCollection: { equals: ctx.collection } },
    ],
  })) as unknown as ExperimentRecord[];

export const manifestKeyOf = (ctx: ExperimentContext, doc: Doc, locale?: string) => {
  const key = ctx.abConfig.generatePath({ doc, locale });
  return typeof key === "string" && key.startsWith("/") ? key : null;
};

export const ownerOf = async (ctx: ExperimentContext, system: AbSystem, manifestKey: string) => {
  const [owner] = (await findAll(system, experimentsSlugOf(ctx.options), {
    manifestKey: { equals: manifestKey },
  })) as unknown as ExperimentRecord[];
  return owner;
};

export const isOwnedBy = (ctx: ExperimentContext, parentId: Id, owner: ExperimentRecord) =>
  owner.parentDocId === String(parentId) && owner.parentCollection === ctx.collection;
