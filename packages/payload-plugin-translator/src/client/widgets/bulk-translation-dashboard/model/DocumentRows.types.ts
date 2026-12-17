import type { DocumentId } from "../../../../types/wire/primitives";
import type { LiveKind } from "../../../entities/translation/index";

export type DocumentRowNote =
  | "unavailable"
  | { state: LiveKind; queuedByPanel: boolean }
  | { state: "failed"; lines: readonly string[] };

export type DocumentRowData = {
  id: DocumentId;
  name: string;
  onThisPage: boolean;
  note: DocumentRowNote | null;
};
