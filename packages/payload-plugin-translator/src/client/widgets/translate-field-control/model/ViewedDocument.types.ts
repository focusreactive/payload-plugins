import type { DocumentAddress } from "../../../entities/translation/index.js";

export type ViewedDocument =
  | { state: "none" }
  | { state: "unsaved" }
  | { state: "saved"; address: DocumentAddress };
