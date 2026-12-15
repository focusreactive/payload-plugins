"use client";

import { PickFields } from "./PickFields";
import type { PickingFields, WholeDocumentFields } from "./TranslateFields.types";
import { WholeDocument } from "./WholeDocument";

type TranslateFieldsProps = PickingFields | WholeDocumentFields;

export function TranslateFields(props: TranslateFieldsProps) {
  return props.mode === "pick" ? <PickFields {...props} /> : <WholeDocument {...props} />;
}
