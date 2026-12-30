import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, PayloadRequest } from "payload";

import {
  AB_INITIAL_PERCENTAGE,
  AB_NEW_SLUG_CONTEXT_KEY,
  AB_PASS_PERCENTAGE_FIELD,
  AB_VARIANT_OF_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";
import type { NewVariantSlug } from "../hooks/variantLockHook";
import { isTranslatedTo } from "../inheritance/translatedLocales";
import type { AbTestingPluginConfig } from "../types/config";
import { variantSlugOf } from "../utils/variantSlug";

export interface CreateVariantInput {
  collection: CollectionSlug;
  id: number | string;
}

const isId = (id: unknown): id is number | string =>
  Number.isSafeInteger(id) || (typeof id === "string" && id.length > 0 && id.length <= 64);

export const parseCreateVariantInput =
  (slug: (input: unknown) => string) =>
  (raw: unknown): CreateVariantInput => {
    const { collection, id } = (raw ?? {}) as { collection?: unknown; id?: unknown };
    if (!isId(id)) {
      throw new GuardError(400, "id is required");
    }
    return { collection: slug(collection) as CollectionSlug, id };
  };

type Tools = Pick<PanelHandlerArgs<CreateVariantInput>, "caller" | "system" | "req">;

const defaultLocaleOf = ({ payload: { config } }: PayloadRequest) =>
  config.localization ? config.localization.defaultLocale : undefined;

const canCopyInRequestLocale = async (
  { caller, system, req }: Tools,
  { collection, id }: CreateVariantInput
) => {
  const { locale, payload } = req;
  const fields = payload.collections[collection]?.config.flattenedFields;
  if (!payload.config.localization || !locale || locale === defaultLocaleOf(req)) return true;
  if (locale === "all" || !fields) return false;
  const readable = await caller.findByIDOrNull({ collection, id, depth: 0 });
  if (!readable) return true;
  const [page] = await system("check whether a page is translated").findStored({
    collection,
    where: { id: { equals: readable.id } },
  });
  return Boolean(page) && (await isTranslatedTo(locale, fields, page ?? {}, req));
};

export const createVariant =
  (options: AbTestingPluginConfig) =>
  async ({
    input,
    caller,
    system,
    req,
  }: Pick<PanelHandlerArgs<CreateVariantInput>, "input" | "caller" | "system" | "req">) => {
    const { collection, id } = input;
    const locale = (await canCopyInRequestLocale({ caller, system, req }, input))
      ? {}
      : { locale: defaultLocaleOf(req) as never };
    const slugField = options.collections[collection]?.slugField ?? DEFAULT_SLUG_FIELD;
    const parent = (await caller.findByID({
      collection,
      id,
      depth: 0,
      ...locale,
    })) as unknown as Record<string, unknown>;
    if (!(await caller.can("update", { collection, id }))) {
      throw new GuardError(403, "Forbidden");
    }
    if (parent[AB_VARIANT_OF_FIELD]) {
      throw new GuardError(400, "A variant cannot have variants of its own");
    }

    const slug = variantSlugOf(parent[slugField] ?? id);
    // A project hook that builds the slug on create would give all variants of a page the same one.
    req.context[AB_NEW_SLUG_CONTEXT_KEY] = { parentId: id, slug } satisfies NewVariantSlug;
    const copy = (await caller
      .duplicate({
        collection,
        id,
        depth: 0,
        ...locale,
        draft: parent._status === "draft",
        data: {
          [slugField]: slug,
          [AB_VARIANT_OF_FIELD]: id,
          [AB_PASS_PERCENTAGE_FIELD]: AB_INITIAL_PERCENTAGE,
        },
      })
      .finally(() => {
        req.context[AB_NEW_SLUG_CONTEXT_KEY] = undefined;
      })) as unknown as Record<string, unknown> | null;

    return {
      id: copy?.id ?? null,
      slug: copy?.[slugField] ?? slug,
      passPercentage: AB_INITIAL_PERCENTAGE,
    };
  };
