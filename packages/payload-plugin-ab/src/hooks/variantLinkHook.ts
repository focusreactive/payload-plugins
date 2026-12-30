import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import {
  type CollectionSlug,
  type FieldAccess,
  type FieldHook,
  Forbidden,
  ValidationError,
  type Where,
} from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_INITIAL_PERCENTAGE, AB_PASS_PERCENTAGE_FIELD, AB_VARIANT_OF_FIELD } from "../constants";
import { fieldAt } from "../inheritance/fieldValue";
import type { AbAccess, CollectionABConfig } from "../types/config";
import { getNestedValue } from "../utils/getNestedValue";
import { resolveId } from "../utils/resolveId";
import { tenantOf } from "../utils/tenantOf";

type Args = HookArgs<FieldHook>;
type Doc = Record<string, unknown>;

const invalid = (message: string, path = AB_VARIANT_OF_FIELD) =>
  new ValidationError({ errors: [{ path, message }] });

// A field hook, not a collection hook: only field hooks know whether the write runs with access off, as the plugin's own writes do.
export const buildVariantLinkHook =
  ({
    collection,
    access,
    abConfig,
  }: {
    collection: CollectionSlug;
    access: AbAccess;
    abConfig: CollectionABConfig;
  }) =>
  async ({
    value,
    operation,
    data = {},
    originalDoc = {},
    overrideAccess,
    req,
    caller,
    system,
  }: Args) => {
    if (overrideAccess) return value;
    const before: Doc = operation === "update" ? originalDoc : {};
    const parentId = resolveId(value);
    // A database can turn another shape into a link, such as a list of one id, that none of the checks below would see.
    if (value && parentId === null) throw invalid("A variant is linked to its original by an id.");
    const previousParentId = resolveId(before[AB_VARIANT_OF_FIELD]);
    const linkChanged = parentId !== previousParentId;
    const incoming = <T>(read: (doc: Doc) => T) =>
      read(data) === undefined ? read(originalDoc) : read(data);
    const share = incoming((doc) => doc[AB_PASS_PERCENTAGE_FIELD]);
    const shareChanged = linkChanged
      ? share != null && share !== AB_INITIAL_PERCENTAGE
      : share !== before[AB_PASS_PERCENTAGE_FIELD];
    const { tenantField } = abConfig;
    const tenant = incoming((doc) => (tenantField ? getNestedValue(doc, tenantField) : null));
    const tenantChanged = Boolean(tenantField) && resolveId(tenant) !== tenantOf(abConfig, before);

    const hasDrafts = hasDraftsEnabled(req.payload.collections[collection]?.config ?? {});
    // The published document and its latest draft can be linked to different pages and belong to different tenants.
    const copiesWhere = async (where: Where, trash = false) => {
      const read = system("check how a page and its variants are linked");
      const copies: Doc[] = [];
      for (const draft of hasDrafts ? [true, false] : [false]) {
        const { docs } = await read.find({ collection, where, depth: 0, draft, limit: 1, trash });
        copies.push(...(docs as unknown as Doc[]));
      }
      return copies;
    };
    // A variant in the trash counts too, because it can come back.
    const hasVariants = async () =>
      (await copiesWhere({ [AB_VARIANT_OF_FIELD]: { equals: originalDoc.id } }, true)).length > 0;

    if (operation === "update" && !parentId && tenantChanged && (await hasVariants())) {
      throw invalid(
        "This page has variants, so it cannot move to another tenant. Delete its variants first, also from the trash.",
        tenantField
      );
    }
    // Linking a page changes these fields on it, and they stay when it is unlinked again.
    const mayTakeInheritedValues = async () => {
      const fields = req.payload.collections[collection]?.config.flattenedFields ?? [];
      const names = Object.keys(abConfig.inheritedFields ?? {}).map((path) => path.split("."));
      const paths = names.flatMap((parts) =>
        parts.map((_, index) => parts.slice(0, index + 1).join("."))
      );
      for (const path of new Set(paths)) {
        const field = fieldAt(fields, path) as { access?: { update?: FieldAccess } };
        const args = { req, id: originalDoc.id, doc: originalDoc, data, siblingData: data };
        if (field.access?.update && !(await field.access.update(args))) return false;
      }
      return true;
    };

    if (!linkChanged && !(parentId && (shareChanged || tenantChanged))) return value;

    const allowed =
      (!parentId || !linkChanged || (await access.createVariant({ req }))) &&
      (!parentId || !shareChanged || (await access.splitTraffic({ req })));
    const parents = [parentId, linkChanged ? previousParentId : null].filter(
      (id): id is number | string => id !== null
    );
    for (const id of parents) {
      if (!(allowed && (await caller.can("update", { collection, id })))) {
        throw new Forbidden(req.t);
      }
    }
    if (!parentId) return null;

    const parentCopies = await copiesWhere({ id: { equals: parentId } });
    if (parentCopies.length === 0) throw new Forbidden(req.t);
    if (parentCopies.some((parent) => resolveId(parent[AB_VARIANT_OF_FIELD]))) {
      throw invalid("A variant cannot have variants of its own.");
    }
    if (linkChanged && operation === "update") {
      if (String(originalDoc.id) === String(parentId))
        throw invalid("A page cannot be a variant of itself.");
      if (await hasVariants()) throw invalid("A page that has variants cannot become a variant.");
      if (previousParentId === null && !(await mayTakeInheritedValues())) {
        throw invalid(
          "You may not change every field that a variant takes from its original, so you cannot turn this page into one. Create a new variant instead."
        );
      }
    }
    if (parentCopies.some((parent) => resolveId(tenant) !== tenantOf(abConfig, parent))) {
      throw invalid("A variant must belong to the same tenant as its original page.");
    }
    return parentId;
  };
