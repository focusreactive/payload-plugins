import type { CollectionSlug, TypedLocale, Where } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import {
  AB_MAX_VARIANT_TOTAL,
  AB_PASS_PERCENTAGE_FIELD,
  AB_VARIANT_OF_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";
import { manifestStore } from "../manifest/store";
import { getLocales } from "../utils/getLocales";
import { isValidPercentage } from "../utils/percentage";
import {
  type AbSystem,
  cascadeContext,
  type ExperimentContext,
  experimentsSlugOf,
} from "./context";

type Doc = Record<string, unknown>;
type Id = number | string;

interface ExperimentRecord {
  id: Id;
  manifestKey: string;
  parentDocId: string;
  parentCollection: string;
  locale?: string | null;
}

const draftsEnabled = ({ req, collection }: ExperimentContext) =>
  hasDraftsEnabled(req.payload.collections[collection]?.config ?? {});

const published = (ctx: ExperimentContext): Where[] =>
  draftsEnabled(ctx) ? [{ _status: { equals: "published" } }] : [];

const findAll = async (
  system: AbSystem,
  collection: CollectionSlug,
  where: Where,
  locale?: string
): Promise<Doc[]> => {
  const { docs } = await system.find({
    collection,
    where,
    depth: 0,
    draft: false,
    pagination: false,
    ...(locale ? { locale: locale as TypedLocale } : {}),
  });
  return docs as unknown as Doc[];
};

const recordsOf = async (ctx: ExperimentContext, system: AbSystem, parentId: Id) =>
  (await findAll(system, experimentsSlugOf(ctx.options), {
    and: [
      { parentDocId: { equals: String(parentId) } },
      { parentCollection: { equals: ctx.collection } },
    ],
  })) as unknown as ExperimentRecord[];

/** Leaves out the variants that a visitor would not reach in this locale: without a slug of its own there, a variant leads to a missing page or back to the original. */
const servedIn = async (
  ctx: ExperimentContext,
  system: AbSystem,
  { parent, key, variants, locale }: { parent: Doc; key: string; variants: Doc[]; locale?: string }
) => {
  const { generateVariantData, generatePath, slugField = DEFAULT_SLUG_FIELD } = ctx.abConfig;
  const reachable = generateVariantData
    ? variants
    : variants.filter((doc) => generatePath({ doc, locale }) !== key);
  const isSlugLocalized = ctx.req.payload.collections[ctx.collection]?.config.flattenedFields.some(
    (field) => field.name === slugField && "localized" in field && field.localized
  );
  if (!(locale && isSlugLocalized) || reachable.length === 0) return reachable;
  const ids = [parent, ...reachable].map(({ id }) => id as Id);
  const docs = await findAll(system, ctx.collection, { id: { in: ids } }, "all");
  const withSlug = new Set(
    docs
      .filter((doc) => (doc[slugField] as Record<string, unknown> | null)?.[locale])
      .map(({ id }) => id)
  );
  return withSlug.has(parent.id) ? reachable.filter(({ id }) => withSlug.has(id)) : reachable;
};

const variantDataOf = (ctx: ExperimentContext, parent: Doc, variants: Doc[], locale?: string) => {
  const shares = variants.map((variant) => variant[AB_PASS_PERCENTAGE_FIELD]);
  const total = shares.reduce<number>((sum, share) => sum + (share as number), 0);
  if (!shares.every(isValidPercentage) || total > AB_MAX_VARIANT_TOTAL) {
    ctx.req.payload.logger.error(
      `[ab] variants of ${ctx.collection} ${String(parent.id)} take ${total}% of traffic; the experiment is paused until the split is fixed`
    );
    return null;
  }
  const { generateVariantData, generatePath, slugField = DEFAULT_SLUG_FIELD } = ctx.abConfig;
  return variants.flatMap((variantDoc) => {
    if (generateVariantData) {
      return [generateVariantData({ doc: parent, variantDoc, locale })];
    }
    const rewritePath = generatePath({ doc: variantDoc, locale });
    return rewritePath
      ? [
          {
            bucket: String(variantDoc[slugField] ?? variantDoc.id),
            rewritePath,
            passPercentage: variantDoc[AB_PASS_PERCENTAGE_FIELD],
          },
        ]
      : [];
  });
};

const manifestKeyOf = (ctx: ExperimentContext, doc: Doc, locale?: string) => {
  const key = ctx.abConfig.generatePath({ doc, locale });
  return typeof key === "string" && key.startsWith("/") ? key : null;
};

const ownerOf = async (ctx: ExperimentContext, system: AbSystem, manifestKey: string) => {
  const [owner] = (await findAll(system, experimentsSlugOf(ctx.options), {
    manifestKey: { equals: manifestKey },
  })) as unknown as ExperimentRecord[];
  return owner;
};

const isOwnedBy = (ctx: ExperimentContext, parentId: Id, owner: ExperimentRecord) =>
  owner.parentDocId === String(parentId) && owner.parentCollection === ctx.collection;

const claimKey = async (
  ctx: ExperimentContext,
  system: AbSystem,
  { parentId, manifestKey, locale }: { parentId: Id; manifestKey: string; locale?: string }
) => {
  const owner = await ownerOf(ctx, system, manifestKey);
  if (owner) {
    return isOwnedBy(ctx, parentId, owner);
  }
  await system.create({
    collection: experimentsSlugOf(ctx.options),
    data: {
      manifestKey,
      parentDocId: String(parentId),
      parentCollection: ctx.collection,
      locale: locale ?? null,
      startedAt: new Date().toISOString(),
    },
    depth: 0,
  });
  return true;
};

const unpublishVariants = async (ctx: ExperimentContext, system: AbSystem, parentId: Id) => {
  if (!draftsEnabled(ctx)) {
    return;
  }
  const variants = await findAll(system, ctx.collection, {
    and: [{ [AB_VARIANT_OF_FIELD]: { equals: parentId } }, ...published(ctx)],
  });
  for (const { id } of variants) {
    await system.update({
      collection: ctx.collection,
      id: id as Id,
      data: { _status: "draft" },
      depth: 0,
      context: cascadeContext(ctx, [parentId, id]),
    });
  }
};

export const syncExperiment = async (ctx: ExperimentContext, parentId: Id) => {
  const system = ctx.system("rebuild the A/B manifest from published pages");
  const store = manifestStore(ctx.options.storage, ctx.system("write the A/B manifest"));
  const records = await recordsOf(ctx, system, parentId);
  let live = false;

  for (const locale of getLocales(ctx.req.payload)) {
    const [parent] = await findAll(
      system,
      ctx.collection,
      { and: [{ id: { equals: parentId } }, ...published(ctx)] },
      locale
    );
    const key = parent ? manifestKeyOf(ctx, parent, locale) : null;
    live ||= Boolean(parent);

    if (parent && key) {
      const variants = await servedIn(ctx, system, {
        parent,
        key,
        locale,
        variants: await findAll(
          system,
          ctx.collection,
          { and: [{ [AB_VARIANT_OF_FIELD]: { equals: parentId } }, ...published(ctx)] },
          locale
        ),
      });
      const data = variants.length > 0 ? variantDataOf(ctx, parent, variants, locale) : null;
      const recorded = records.some((record) => record.manifestKey === key);
      if (data && data.length > 0) {
        if (recorded || (await claimKey(ctx, system, { parentId, manifestKey: key, locale }))) {
          await store.write(key, data);
        } else {
          ctx.req.payload.logger.error(
            `[ab] ${ctx.collection} ${String(parentId)} maps to ${key}, which another page already uses; its variants are not served until the paths differ`
          );
        }
      } else if (recorded) {
        await store.clear(key);
      }
    }

    for (const record of records) {
      if ((record.locale ?? undefined) === locale && record.manifestKey !== key) {
        await store.clear(record.manifestKey);
        await system.delete({
          collection: experimentsSlugOf(ctx.options),
          id: record.id,
          depth: 0,
        });
      }
    }
  }

  if (!live) {
    await unpublishVariants(ctx, system, parentId);
  }
};

interface DeletedPage {
  page: Doc | null;
  variantIds: Id[];
}

const deletedPageKey = (ctx: ExperimentContext, id: Id) =>
  `abDeletedPage:${ctx.collection}:${String(id)}`;

/** Remembers a page before it is deleted: the database drops the link of its variants along with it, and the response may leave out its fields. */
export const rememberPage = async (ctx: ExperimentContext, id: Id) => {
  const system = ctx.system("find the variants of a page that is being deleted");
  const page = (await system.findByIDOrNull({
    collection: ctx.collection,
    id,
    depth: 0,
    trash: true,
  })) as Doc | null;
  const variants = await findAll(system, ctx.collection, {
    [AB_VARIANT_OF_FIELD]: { equals: id },
  });
  ctx.req.context[deletedPageKey(ctx, id)] = {
    page,
    variantIds: variants.map((variant) => variant.id as Id),
  } satisfies DeletedPage;
};

export const takeDeletedPage = (ctx: ExperimentContext, id: Id): DeletedPage => {
  const key = deletedPageKey(ctx, id);
  const remembered = ctx.req.context[key] as DeletedPage | undefined;
  ctx.req.context[key] = undefined;
  return remembered ?? { page: null, variantIds: [] };
};

export const removeExperiment = async (
  ctx: ExperimentContext,
  parent: Doc,
  variantIds: readonly Id[]
) => {
  const system = ctx.system("remove the variants and manifest entries of a deleted page");
  const store = manifestStore(ctx.options.storage, ctx.system("write the A/B manifest"));
  const parentId = parent.id as Id;
  const records = await recordsOf(ctx, system, parentId);
  const keys = new Set(records.map((record) => record.manifestKey));
  const locale = ctx.req.locale && ctx.req.locale !== "all" ? ctx.req.locale : undefined;
  const ownKey = manifestKeyOf(ctx, parent, locale);
  if (ownKey && !keys.has(ownKey)) {
    const owner = await ownerOf(ctx, system, ownKey);
    if (!owner || isOwnedBy(ctx, parentId, owner)) {
      keys.add(ownKey);
    }
  }
  for (const key of keys) {
    await store.clear(key);
  }
  for (const id of variantIds) {
    await system.delete({
      collection: ctx.collection,
      id,
      depth: 0,
      context: cascadeContext(ctx, [parentId, id]),
    });
  }
  for (const record of records) {
    await system.delete({ collection: experimentsSlugOf(ctx.options), id: record.id, depth: 0 });
  }
};
