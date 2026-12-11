import { type DocumentAddress, storedKeyOf } from "../document-address/index.js";
import type { FieldLike } from "../../kernel/field-traversal/types.js";
import type { LanguageTable } from "../../../traversal/index.js";
import { fingerprintFieldContents } from "./computeFieldFingerprints.js";
import type { FieldFingerprints } from "./computeFieldFingerprints.js";
import { translatableFields } from "./translatableFields.js";

export type SchemaLookup = { get(collection: string): FieldLike[] | undefined };

/**
 * `null` when the plugin manages no schema for this document's collection or global.
 */
export type SourceFingerprinter = (
  document: DocumentAddress,
  doc: Record<string, unknown>
) => FieldFingerprints | null;

export const sourceFingerprinter =
  (schemas: SchemaLookup, walk: LanguageTable): SourceFingerprinter =>
  (document, doc) => {
    const schema = schemas.get(storedKeyOf(document).slug);
    if (!schema) return null;
    return fingerprintFieldContents(translatableFields(doc, schema, walk));
  };
