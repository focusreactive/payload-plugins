import { GuardError, type Caller } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, PayloadRequest } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import {
  AB_MAX_VARIANT_TOTAL,
  AB_PASS_PERCENTAGE_FIELD,
  AB_PENDING_PERCENTAGES_FIELD,
  AB_VARIANT_OF_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";
import type { CreateVariantInput } from "../endpoints/createVariant";
import type { AbTestingPluginConfig } from "../types/config";
import { isValidPercentage } from "../utils/percentage";

export interface SplitTrafficInput extends CreateVariantInput {
  split: Record<string, number>;
}

interface TestArgs<I> {
  input: I;
  caller: Caller;
  req: PayloadRequest;
}

const MAX_ID_LENGTH = 64;

const isSplit = (value: unknown): value is Record<string, number> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const entries = Object.entries(value);
  return (
    entries.length >= 1 &&
    entries.length <= AB_MAX_VARIANT_TOTAL &&
    entries.every(
      ([id, share]) => id.length > 0 && id.length <= MAX_ID_LENGTH && isValidPercentage(share)
    )
  );
};

export const parseSplitTrafficInput =
  (parseBase: (raw: unknown) => CreateVariantInput) =>
  (raw: unknown): SplitTrafficInput => {
    const { split } = (raw ?? {}) as { split?: unknown };
    if (!isSplit(split)) {
      throw new GuardError(
        400,
        `split maps variant ids to whole percentages from 1 to ${AB_MAX_VARIANT_TOTAL}`
      );
    }
    return { ...parseBase(raw), split };
  };

const readTest = async (
  options: AbTestingPluginConfig,
  caller: Caller,
  { collection, id }: CreateVariantInput
) => {
  const slugField = options.collections[collection]?.slugField ?? DEFAULT_SLUG_FIELD;
  await caller.findByID({ collection, id, depth: 0 });
  const { docs } = await caller.find({
    collection,
    where: { [AB_VARIANT_OF_FIELD]: { equals: id } },
    draft: true,
    depth: 0,
    pagination: false,
  });
  const variants = (docs as unknown as Record<string, unknown>[]).map((doc) => ({
    id: doc.id as number | string,
    slug: (doc[slugField] as string | undefined) ?? null,
    status: (doc._status as string | undefined) ?? null,
    passPercentage: (doc[AB_PASS_PERCENTAGE_FIELD] as number | null | undefined) ?? 1,
  }));
  const variantTotal = variants.reduce((sum, variant) => sum + variant.passPercentage, 0);
  return { originalPercentage: Math.max(0, 100 - variantTotal), variantTotal, variants };
};

export const getTest =
  (options: AbTestingPluginConfig) =>
  ({ input, caller }: Pick<TestArgs<CreateVariantInput>, "input" | "caller">) =>
    readTest(options, caller, input);

export const splitTraffic =
  (options: AbTestingPluginConfig) =>
  async ({ input, caller, req }: TestArgs<SplitTrafficInput>) => {
    const { collection, id, split } = input;
    const { variants } = await readTest(options, caller, input);
    const known = new Set(variants.map((variant) => String(variant.id)));
    if (!Object.keys(split).every((variantId) => known.has(variantId))) {
      throw new GuardError(400, "split names an id that is not a variant of this page");
    }
    const total = variants.reduce(
      (sum, variant) => sum + (split[String(variant.id)] ?? variant.passPercentage),
      0
    );
    if (total > AB_MAX_VARIANT_TOTAL) {
      throw new GuardError(
        400,
        `The variants would take ${total}% of the traffic; the total cannot exceed ${AB_MAX_VARIANT_TOTAL}%`
      );
    }
    await caller.update({
      collection,
      id,
      depth: 0,
      draft: hasDraftsEnabled(req.payload.collections[collection as CollectionSlug]?.config ?? {}),
      data: { [AB_PENDING_PERCENTAGES_FIELD]: split } as never,
    });
    return readTest(options, caller, input);
  };
