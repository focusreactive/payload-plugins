import type { DocumentAddress } from "../../../entities/translation/index";

export type ViewedDocument =
  | { state: "none" }
  | { state: "unsaved" }
  | { state: "saved"; address: DocumentAddress };
