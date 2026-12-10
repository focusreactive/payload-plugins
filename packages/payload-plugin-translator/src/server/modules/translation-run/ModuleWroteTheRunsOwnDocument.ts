import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import { TranslatorError } from "../../../core/errors/index.js";

export type GuardedWrite =
  | "create"
  | "update"
  | "delete"
  | "duplicate"
  | "restoreVersion"
  | "updateGlobal"
  | "restoreGlobalVersion";

function describeTheRunsDocument(document: DocumentAddress): string {
  return document.kind === "global"
    ? `on the global "${document.global}", which is the global this run is translating`
    : `on "${document.collection}", which is the collection this run is translating`;
}

/**
 * Raised before any write, yet `mustPropagate`: inside a transaction the run stops rather than carry
 * on past a module that believes it wrote.
 */
export class ModuleWroteTheRunsOwnDocument extends TranslatorError {
  readonly mustPropagate = true;

  constructor(operation: GuardedWrite, document: DocumentAddress) {
    super(`a translation-run module called \`${operation}\` ${describeTheRunsDocument(document)}`);
  }
}
