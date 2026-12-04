"use client";

import { PickFields } from "./PickFields.js";
import type { PickingFields, WholeDocumentFields } from "./TranslateFields.types.js";
import { WholeDocument } from "./WholeDocument.js";

type TranslateFieldsProps = PickingFields | WholeDocumentFields;

/** One locale's fields: pick some for a partial run, or see what a whole first run takes. */
export function TranslateFields(props: TranslateFieldsProps) {
  return props.mode === "pick" ? <PickFields {...props} /> : <WholeDocument {...props} />;
}
