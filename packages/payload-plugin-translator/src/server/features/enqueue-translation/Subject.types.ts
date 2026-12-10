import type { GlobalAddress } from "../../../core/domain/document-address/index.js";

export type WhichDocuments = { kind: "named"; ids: readonly string[] } | { kind: "every" };

export type Subject =
  | { kind: "collection"; slug: string; which: WhichDocuments }
  | { kind: "global"; address: GlobalAddress };
