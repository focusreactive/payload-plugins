import type { CollectionSlug, PayloadRequest, TypedLocale } from "payload";
import type { ResolvedAbConfig } from "../../config/resolveAbConfig";
import { AB_CONTROL_BUCKET } from "../../constants/ab";
import type { Lookup } from "../../types/lookup";
import type { AbExperimentRecord } from "./getAbExperimentRecords";

export interface BucketMeta {
  configuredShare: number | null;
  name: string | null;
}

const MAX_VARIANTS = 100;

function readPath(doc: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];

    return undefined;
  }, doc);
}

// A record names its parent collection; only a collection of this config that carries the A/B
// variant field is followed, and the locale only when the config has it.
function parentOf(record: AbExperimentRecord, ab: ResolvedAbConfig, req: PayloadRequest) {
  const collection = req.payload.collections[record.parentCollection as CollectionSlug];
  const hasVariants = collection?.config.flattenedFields.some(
    (field) => field.name === ab.variantFields.variantOf
  );
  if (!(hasVariants && record.parentDocId)) return null;

  const localization = req.payload.config.localization;
  const locales = localization ? localization.localeCodes : [];
  const locale = record.locale && locales.includes(record.locale) ? record.locale : undefined;

  return { collection: record.parentCollection as CollectionSlug, locale };
}

export async function getExperimentBucketMeta(
  record: AbExperimentRecord,
  ab: ResolvedAbConfig,
  { req, caller }: Lookup
): Promise<Record<string, BucketMeta>> {
  const variantFields = ab.variantFields;
  const parent = parentOf(record, ab, req);

  const { docs } = parent
    ? await caller.find({
        collection: parent.collection,
        where: { [variantFields.variantOf]: { equals: record.parentDocId } },
        draft: false,
        depth: 0,
        limit: MAX_VARIANTS,
        locale: parent.locale as TypedLocale | undefined,
      } as never)
    : { docs: [] };

  const out: Record<string, BucketMeta> = {};
  let variantShareSum = 0;

  for (const doc of docs as Array<Record<string, unknown>>) {
    const slug = String(readPath(doc, variantFields.slug) ?? "");
    if (!slug) continue;

    const pct = Number(readPath(doc, variantFields.passPercentage) ?? 0);
    const share = Number.isFinite(pct) ? pct / 100 : null;
    if (share != null) variantShareSum += share;

    const rawName = readPath(doc, variantFields.name);
    const name = typeof rawName === "string" && rawName.trim() ? rawName : slug;

    out[slug] = { configuredShare: share, name };
  }

  out[AB_CONTROL_BUCKET] = {
    configuredShare: Math.max(0, 1 - variantShareSum),
    name: null,
  };

  return out;
}
