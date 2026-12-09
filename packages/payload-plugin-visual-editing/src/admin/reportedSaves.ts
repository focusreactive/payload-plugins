import type { VeDocument } from "../shared/protocol.js";

import { isPlainObject } from "../shared/plainObject.js";
import { documentAddressOf } from "../shared/veDocument.js";

export const SAVES_KEPT_PER_DOCUMENT = 20;

export type ReportedSaves = {
  isReported(document: VeDocument, savedAt: string): boolean;
  remember(document: VeDocument, savedAt: string): void;
};

export const savedAtOf = (data: unknown): string | undefined =>
  isPlainObject(data) && typeof data.updatedAt === "string" ? data.updatedAt : undefined;

export function createReportedSaves(): ReportedSaves {
  const reported = new Map<string, string[]>();

  return {
    isReported: (document, savedAt) =>
      reported.get(documentAddressOf(document))?.includes(savedAt) ?? false,
    remember(document, savedAt) {
      const address = documentAddressOf(document);
      const earlier = (reported.get(address) ?? []).filter((at) => at !== savedAt);
      reported.set(address, [...earlier, savedAt].slice(-SAVES_KEPT_PER_DOCUMENT));
    },
  };
}

export const reportedSaves = createReportedSaves();
