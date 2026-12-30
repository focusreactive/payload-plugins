import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import {
  type CollectionBeforeChangeHook,
  type CollectionSlug,
  ValidationError,
  type Where,
} from "payload";

import {
  AB_INITIAL_PERCENTAGE,
  AB_MAX_VARIANT_TOTAL,
  AB_PASS_PERCENTAGE_FIELD,
  AB_PENDING_PERCENTAGES_FIELD,
  AB_VARIANT_OF_FIELD,
} from "../constants";
import { isInCascade } from "../experiment/context";
import { buildPercentagePlan } from "../utils/buildPercentagePlan";
import { pendingEntries, previousParents } from "../utils/requestNotes";
import { resolveId } from "../utils/resolveId";

type Args = HookArgs<CollectionBeforeChangeHook>;

const shareOf = (doc: Record<string, unknown>) => {
  const value = doc[AB_PASS_PERCENTAGE_FIELD];
  return typeof value === "number" ? value : 0;
};

export function buildParentBeforeChangeHook(parentCollectionSlug: string) {
  const collection = parentCollectionSlug as CollectionSlug;

  return async ({ data, originalDoc, req, operation, system }: Args) => {
    if (originalDoc && isInCascade(req, collection, originalDoc.id)) return data;

    const parentId = resolveId(
      AB_VARIANT_OF_FIELD in data ? data[AB_VARIANT_OF_FIELD] : originalDoc?.[AB_VARIANT_OF_FIELD]
    );
    const read = () => system("check the traffic split of a page's variants");

    if (operation === "update" && originalDoc) {
      const { id } = originalDoc;
      // A save that was refused earlier in the same request must not leave its split to this one.
      pendingEntries.take(req, collection, id);
      const live = (await read().findByIDOrNull({
        collection,
        id,
        depth: 0,
        trash: true,
      })) as Record<string, unknown> | null;
      const parents = [originalDoc, live].flatMap(
        (doc) => resolveId(doc?.[AB_VARIANT_OF_FIELD]) ?? []
      );
      const noted = previousParents.take(req, collection, id) ?? [];
      previousParents.save(req, collection, id, [...new Set([...noted, ...parents])]);
    }

    if (parentId) {
      const share = data[AB_PASS_PERCENTAGE_FIELD] ?? originalDoc?.[AB_PASS_PERCENTAGE_FIELD];
      // A variant without a share would pause the whole test.
      data[AB_PASS_PERCENTAGE_FIELD] = share ?? AB_INITIAL_PERCENTAGE;
      const passPercentage = shareOf(data);

      const conditions: Where[] = [{ [AB_VARIANT_OF_FIELD]: { equals: parentId } }];
      if (operation === "update" && originalDoc?.id) {
        conditions.push({ id: { not_equals: originalDoc.id } });
      }

      const { docs: siblings } = await read().find({
        collection,
        where: { and: conditions },
        depth: 0,
        draft: true,
        pagination: false,
      });

      const existingSum = (siblings as Record<string, unknown>[]).reduce(
        (sum, doc) => sum + shareOf(doc),
        0
      );

      if (existingSum + passPercentage > AB_MAX_VARIANT_TOTAL) {
        throw new ValidationError({
          errors: [
            {
              path: AB_PASS_PERCENTAGE_FIELD,
              message: `Other variants already take ${existingSum}% of this page's traffic. This variant cannot exceed ${Math.max(0, AB_MAX_VARIANT_TOTAL - existingSum)}%.`,
            },
          ],
        });
      }

      return data;
    }

    const ownId = originalDoc?.id ?? data.id;
    if (!ownId) return data;

    const pending = data[AB_PENDING_PERCENTAGES_FIELD];
    const hasPending =
      typeof pending === "object" && pending !== null && Object.keys(pending).length > 0;
    const isPublish = data._status !== "draft";
    if (!hasPending && !isPublish) return data;

    const where: Where = { [AB_VARIANT_OF_FIELD]: { equals: ownId } };
    const findArgs = { collection, where, depth: 0, pagination: false } as const;

    const draftResult = await read().find({ ...findArgs, draft: true });
    if (draftResult.docs.length === 0) return data;
    const publishedResult = await read().find({ ...findArgs, draft: false });

    const plan = buildPercentagePlan({
      pending: hasPending ? (pending as Record<string, unknown>) : {},
      draftDocs: draftResult.docs,
      publishedDocs: publishedResult.docs,
    });

    if (plan.total > AB_MAX_VARIANT_TOTAL) {
      throw new ValidationError({
        errors: [
          {
            path: AB_PENDING_PERCENTAGES_FIELD,
            message: `Total variant traffic is ${plan.total}%. It cannot exceed ${AB_MAX_VARIANT_TOTAL}%; the original page keeps at least ${100 - AB_MAX_VARIANT_TOTAL}%.`,
          },
        ],
      });
    }

    if (plan.entries.length > 0) {
      pendingEntries.save(req, collection, ownId, plan.entries);
    }

    return data;
  };
}
