import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import { type CollectionSlug, type FieldHook, Forbidden, ValidationError } from "payload";

import { AB_INITIAL_PERCENTAGE, AB_PASS_PERCENTAGE_FIELD, AB_VARIANT_OF_FIELD } from "../constants";
import type { AbAccess } from "../types/config";
import { getNestedValue } from "../utils/getNestedValue";
import { resolveId } from "../utils/resolveId";

type Args = HookArgs<FieldHook>;
type Doc = Record<string, unknown>;

const invalid = (message: string, path = AB_VARIANT_OF_FIELD) =>
  new ValidationError({ errors: [{ path, message }] });

// A field hook, not a collection hook: only field hooks know whether the write runs with access off, as the plugin's own writes do.
export const buildVariantLinkHook =
  ({
    collection,
    access,
    tenantField,
  }: {
    collection: CollectionSlug;
    access: AbAccess;
    tenantField?: string;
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
    const previousParentId = resolveId(before[AB_VARIANT_OF_FIELD]);
    const linkChanged = parentId !== previousParentId;
    const incoming = <T>(read: (doc: Doc) => T) =>
      read(data) === undefined ? read(originalDoc) : read(data);
    const share = incoming((doc) => doc[AB_PASS_PERCENTAGE_FIELD]);
    const shareChanged = linkChanged
      ? share != null && share !== AB_INITIAL_PERCENTAGE
      : share !== before[AB_PASS_PERCENTAGE_FIELD];
    const tenantOf = (doc: Doc) =>
      tenantField ? resolveId(getNestedValue(doc, tenantField)) : null;
    const tenant = incoming((doc) => (tenantField ? getNestedValue(doc, tenantField) : null));
    const tenantChanged = Boolean(tenantField) && resolveId(tenant) !== tenantOf(before);

    const hasVariants = async () => {
      const { totalDocs } = await system("check if a page has variants").count({
        collection,
        where: { [AB_VARIANT_OF_FIELD]: { equals: originalDoc.id } },
      });
      return totalDocs > 0;
    };

    if (operation === "update" && !parentId && tenantChanged && (await hasVariants())) {
      throw invalid(
        "This page has variants, so it cannot move to another tenant. Delete its variants first.",
        tenantField
      );
    }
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
    if (!parentId) return value;

    const read = system("check the parent a variant is linked to");
    const { docs } = await read.find({
      collection,
      where: { id: { equals: parentId } },
      depth: 0,
      draft: true,
      limit: 1,
    });
    const parent = docs[0] as Doc | undefined;
    if (!parent) throw new Forbidden(req.t);
    if (resolveId(parent[AB_VARIANT_OF_FIELD])) {
      throw invalid("A variant cannot have variants of its own.");
    }
    if (linkChanged && operation === "update") {
      if (originalDoc.id === parentId) throw invalid("A page cannot be a variant of itself.");
      if (await hasVariants()) throw invalid("A page that has variants cannot become a variant.");
    }
    if (tenantField && resolveId(tenant) !== tenantOf(parent)) {
      throw invalid("A variant must belong to the same tenant as its original page.");
    }
    return value;
  };
