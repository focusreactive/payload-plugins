"use client";

import { PickFields } from "./PickFields.js";
import type { PickingFields, WholeDocumentFields } from "./TranslateFields.types.js";
import { WholeDocument } from "./WholeDocument.js";

type TranslateFieldsProps = PickingFields | WholeDocumentFields;

export function TranslateFields(props: TranslateFieldsProps) {
  return props.mode === "pick" ? <PickFields {...props} /> : <WholeDocument {...props} />;
}
