import type { Where } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import {
  AB_MAX_VARIANT_TOTAL,
  AB_PASS_PERCENTAGE_FIELD,
  AB_VARIANT_OF_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";
import { isLocalized } from "../inheritance/fieldValue";
import { isTranslatedTo } from "../inheritance/translatedLocales";
import { manifestStore } from "../manifest/store";
import { getLocales } from "../utils/getLocales";
import { isValidPercentage } from "../utils/percentage";
import {
  type AbSystem,
  cascadeContext,
  type ExperimentContext,
  experimentsSlugOf,
} from "./context";
import {
  type Doc,
  findAll,
  type Id,
  isOwnedBy,
  manifestKeyOf,
  ownerOf,
  recordsOf,
} from "./records";

const draftsEnabled = ({ req, collection }: ExperimentContext) =>
  hasDraftsEnabled(req.payload.collections[collection]?.config ?? {});

const published = (ctx: ExperimentContext): Where[] =>
  draftsEnabled(ctx) ? [{ _status: { equals: "published" } }] : [];

/** Leaves out the variants that a visitor would not reach or could not read in this locale: without a slug of its own there, a variant leads to a missing page or back to the original. */
const servedIn = async (
  ctx: ExperimentContext,
  system: AbSystem,
  { parent, key, variants, locale }: { parent: Doc; key: string; variants: Doc[]; locale?: string }
) => {
  const { generateVariantData, generatePath, slugField = DEFAULT_SLUG_FIELD } = ctx.abConfig;
  const reachable = generateVariantData
    ? variants
    : variants.filter((doc) => generatePath({ doc, locale }) !== key);
  const { localization } = ctx.req.payload.config;
  const fields = ctx.req.payload.collections[ctx.collection]?.config.flattenedFields ?? [];
  if (!(locale && localization) || reachable.length === 0) return reachable;
  const isSlugLocalized = fields.some(
    (field) => field.name === slugField && isLocalized(field, ctx.req.payload)
  );
  const isTranslated = async (doc: Doc) =>
    (!isSlugLocalized || Boolean((doc[slugField] as Record<string, unknown> | null)?.[locale])) &&
    (locale === localization.defaultLocale || (await isTranslatedTo(locale, fields, doc, ctx.req)));
  const ids = [parent, ...reachable].map(({ id }) => id as Id);
  const translated = new Set<unknown>();
  for (const doc of await findAll(system, ctx.collection, { id: { in: ids } }, { locale: "all" })) {
    if (await isTranslated(doc)) translated.add(doc.id);
  }
  return translated.has(parent.id) ? reachable.filter(({ id }) => translated.has(id)) : reachable;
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
      // Checks only the status: a variant with unfinished content must not keep the page online.
      unpublishAllLocales: true,
      depth: 0,
      context: cascadeContext(ctx, [parentId, id]),
    });
  }
};

export const syncExperiment = async (ctx: ExperimentContext, parentId: Id) => {
  const system = ctx.system("rebuild the A/B manifest from published pages");
  const store = manifestStore(ctx);
  const records = await recordsOf(ctx, system, parentId);
  const keys = new Set<string>();
  let live = false;

  for (const locale of getLocales(ctx.req.payload)) {
    const [parent] = await findAll(
      system,
      ctx.collection,
      { and: [{ id: { equals: parentId } }, ...published(ctx)] },
      { locale }
    );
    const key = parent ? manifestKeyOf(ctx, parent, locale) : null;
    live ||= Boolean(parent);
    if (key) keys.add(key);

    if (parent && key) {
      const variants = await servedIn(ctx, system, {
        parent,
        key,
        locale,
        variants: await findAll(
          system,
          ctx.collection,
          { and: [{ [AB_VARIANT_OF_FIELD]: { equals: parentId } }, ...published(ctx)] },
          { locale }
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
  }

  for (const record of records) {
    if (keys.has(record.manifestKey)) continue;
    await store.clear(record.manifestKey);
    await system.delete({ collection: experimentsSlugOf(ctx.options), id: record.id, depth: 0 });
  }

  if (!live) {
    await unpublishVariants(ctx, system, parentId);
  }
};
