import { randomUUID } from "node:crypto";

import { type Caller, GuardError } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug } from "payload";

import {
  AB_INITIAL_PERCENTAGE,
  AB_PASS_PERCENTAGE_FIELD,
  AB_VARIANT_OF_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";
import type { AbTestingPluginConfig } from "../types/config";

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

export const createVariant =
  (options: AbTestingPluginConfig) =>
  async ({ input, caller }: { input: CreateVariantInput; caller: Caller }) => {
    const { collection, id } = input;
    const slugField = options.collections[collection]?.slugField ?? DEFAULT_SLUG_FIELD;
    const parent = (await caller.findByID({ collection, id, depth: 0 })) as unknown as Record<
      string,
      unknown
    >;
    if (!(await caller.can("update", { collection, id }))) {
      throw new GuardError(403, "Forbidden");
    }
    if (parent[AB_VARIANT_OF_FIELD]) {
      throw new GuardError(400, "A variant cannot have variants of its own");
    }

    const slug = `${String(parent[slugField] ?? id)}--${randomUUID().slice(0, 6)}`;
    const copy = (await caller.duplicate({
      collection,
      id,
      depth: 0,
      draft: parent._status === "draft",
      data: {
        [slugField]: slug,
        [AB_VARIANT_OF_FIELD]: id,
        [AB_PASS_PERCENTAGE_FIELD]: AB_INITIAL_PERCENTAGE,
      } as never,
    })) as unknown as Record<string, unknown> | null;

    return Response.json(
      { id: copy?.id ?? null, slug, passPercentage: AB_INITIAL_PERCENTAGE },
      { status: 201 }
    );
  };
