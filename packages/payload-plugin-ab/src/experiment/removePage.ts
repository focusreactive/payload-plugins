import { AB_VARIANT_OF_FIELD } from "../constants";
import { manifestStore, withManifestLock } from "../manifest/store";
import { requestNote } from "../utils/requestNotes";
import { resolveId } from "../utils/resolveId";
import { cascadeContext, type ExperimentContext, experimentsSlugOf } from "./context";
import {
  type Doc,
  findAll,
  type Id,
  isOwnedBy,
  manifestKeyOf,
  ownerOf,
  recordsOf,
} from "./records";
import { syncExperiment } from "./syncExperiment";

interface DeletedPage {
  page: Doc;
  variantIds: Id[];
}

export const deletedPages = requestNote<DeletedPage | null>("abDeletedPage");

/** Reads a page before it is deleted: the database drops the link of its variants along with it, and the response may leave out its fields. */
export const readBeforeDelete = async (
  ctx: ExperimentContext,
  id: Id
): Promise<DeletedPage | null> => {
  const { collection } = ctx;
  const system = ctx.system("find the variants of a page that is being deleted");
  const page = await system.findByIDOrNull({ collection, id, depth: 0, trash: true });
  if (!page) return null;
  const variants = await findAll(
    system,
    collection,
    { [AB_VARIANT_OF_FIELD]: { equals: id } },
    { trash: true }
  );
  return { page: page as unknown as Doc, variantIds: variants.map((variant) => variant.id as Id) };
};

const removeVariants = async (ctx: ExperimentContext, pageId: Id, variantIds: readonly Id[]) => {
  const { collection } = ctx;
  const system = ctx.system("remove the variants of a deleted page");
  for (const id of variantIds) {
    const context = cascadeContext(ctx, [pageId, id]);
    if (await system.findByIDOrNull({ collection, id, depth: 0, trash: true })) {
      await system.delete({ collection, id, depth: 0, trash: true, context });
    }
  }
  // MongoDB keeps the link of a page that was made a variant only in its draft, which would lock that page for good.
  const { docs: linkedInDraft } = await system.find({
    collection,
    where: { [AB_VARIANT_OF_FIELD]: { equals: pageId } },
    depth: 0,
    draft: true,
    pagination: false,
    trash: true,
  });
  for (const { id } of linkedInDraft as unknown as { id: Id }[]) {
    await system.update({
      collection,
      id,
      data: { [AB_VARIANT_OF_FIELD]: null },
      depth: 0,
      draft: true,
      trash: true,
      context: cascadeContext(ctx, [pageId, id]),
    });
  }
};

const removeTest = async (ctx: ExperimentContext, page: Doc) => {
  const system = ctx.system("remove the manifest entries of a deleted page");
  const store = manifestStore(ctx);
  const pageId = page.id as Id;
  const records = await recordsOf(ctx, system, pageId);
  const keys = new Set(records.map((record) => record.manifestKey));
  const locale = ctx.req.locale && ctx.req.locale !== "all" ? ctx.req.locale : undefined;
  const ownKey = manifestKeyOf(ctx, page, locale);
  if (ownKey && !keys.has(ownKey)) {
    const owner = await ownerOf(ctx, system, ownKey);
    if (!owner || isOwnedBy(ctx, pageId, owner)) keys.add(ownKey);
  }
  for (const key of keys) {
    await store.clear(key);
  }
  for (const record of records) {
    await system.delete({ collection: experimentsSlugOf(ctx.options), id: record.id, depth: 0 });
  }
};

export const removePage = async (ctx: ExperimentContext, { page, variantIds }: DeletedPage) => {
  const id = page.id as Id;
  const system = ctx.system("check that a page is gone before its variants are removed");
  if (await system.findByIDOrNull({ collection: ctx.collection, id, depth: 0, trash: true }))
    return;

  await removeVariants(ctx, id, variantIds);
  await withManifestLock(ctx, () => removeTest(ctx, page));
  const parentId = resolveId(page[AB_VARIANT_OF_FIELD]);
  if (parentId) await syncExperiment(ctx, parentId);
};
