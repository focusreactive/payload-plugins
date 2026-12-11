import { isLocalizedFieldLike } from "../../../core/domain/content-projection/translatableLeaf.js";
import {
  ARRAY_ELEMENT,
  type BlockLike,
  elementName,
  type FieldLike,
  inlineBlocks,
  referencedBlocks,
  walkSchema,
} from "../../../core/kernel/field-traversal/index.js";
import type { LeafFieldLike, TabLike } from "../../../core/kernel/field-traversal/types.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import { chainBefore } from "../../shared/payload/contribute.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";
import { managedDocumentsOf } from "../../shared/payload/managedDocuments.js";
import { schemaKeyOf } from "../../shared/payload/schemaKeyOf.js";
import type { SanitizedPayload } from "./StoredOnce.shapes.js";

type StoredAs = "per-locale" | "once";

type StoredByPath = Map<string, StoredAs>;

type Correction = { path: string } & (
  | { kind: "leaf"; declared: LeafFieldLike }
  | { kind: "container"; declared: FieldLike | TabLike }
);

const printed = (collection: string, path: readonly string[]): string => {
  const tokens = path.filter((token) => token !== ARRAY_ELEMENT).map(elementName);
  return [collection, ...tokens].join(".");
};

function storedPerLocale(
  sanitized: FieldLike[],
  blocksOf: (field: FieldLike) => readonly BlockLike[]
): StoredByPath {
  const stored: StoredByPath = new Map();
  walkSchema(sanitized, {
    blocksOf,
    visit: (node) => {
      const inherited = stored.get(node.path.slice(0, -1).join(".")) === "per-locale";
      const own = node.kind === "tab" ? node.tab : node.field;
      const declaresItself = node.kind !== "element" && isLocalizedFieldLike(own);
      stored.set(node.path.join("."), inherited || declaresItself ? "per-locale" : "once");
    },
  });
  return stored;
}

function disagreements(collection: string, copy: FieldLike[], stored: StoredByPath): Correction[] {
  const found: Correction[] = [];
  walkSchema(copy, {
    blocksOf: inlineBlocks,
    visit: (node) => {
      if (node.kind === "element") return;
      const declared = node.kind === "tab" ? node.tab : node.field;
      const storedOnceHere = stored.get(node.path.join(".")) === "once";
      if (!isLocalizedFieldLike(declared) || !storedOnceHere) return;
      const path = printed(collection, node.path);
      if (node.kind === "leaf") found.push({ kind: "leaf", declared: node.leaf, path });
      else found.push({ kind: "container", declared, path });
    },
  });
  return found;
}

const warningOf = (paths: readonly string[]): string => {
  return (
    "translator: these fields are declared localized, but Payload stores them once for every " +
    "locale, because the same block or field object is also used under a localized field. They " +
    `are not translated; give each use its own object to translate them: ${paths.join(", ")}`
  );
};

function correctStoredOnce(
  copy: CollectionSchemaMap,
  managed: ManagedDocuments,
  payload: SanitizedPayload
): void {
  try {
    const blocksOf = referencedBlocks(payload.config.blocks ?? []);
    const corrections = managedDocumentsOf(payload.config, managed).flatMap((entry) => {
      const projected = copy.get(schemaKeyOf(entry));
      if (!projected) return [];
      const stored = storedPerLocale(entry.config.fields, blocksOf);
      return disagreements(entry.slug, projected, stored);
    });
    for (const correction of corrections) {
      delete correction.declared.localized;
      if (correction.kind === "leaf") correction.declared.storedOnce = true;
    }
    if (corrections.length === 0) return;
    payload.logger.warn(warningOf(corrections.map((correction) => correction.path).sort()));
  } catch (err) {
    payload.logger.error({
      err,
      msg: "translator: could not check which localized fields Payload stores once",
    });
  }
}

/**
 * At `onInit`, corrects `schemaMap` in place: a node declared `localized` that Payload stores once
 * for every locale loses `localized`, and such a leaf is marked `storedOnce`.
 * Payload's sanitize deletes `localized` in place under a localized parent, so a block or field
 * object sanitized there first is stored once in its later non-localized uses too
 * (payload 3.90 `fields/config/sanitize.js`).
 * Runs before the host's `onInit`, so the host's boot code reads the corrected copy.
 */
export const configureStoredOnce = (
  schemaMap: CollectionSchemaMap,
  managed: ManagedDocuments
): ConfigModifier => {
  return (config) => {
    config.onInit = chainBefore(config.onInit, (payload) => {
      correctStoredOnce(schemaMap, managed, payload);
    });
    return config;
  };
};
