import { APIError, type PayloadRequest } from "payload";

import type { DocumentId } from "./requestNotes";
import { isInTransaction } from "./runEach";

export interface BulkResult {
  docs: { id: DocumentId }[];
  errors: { id: DocumentId; isPublic: boolean; message: string }[];
}

/** Runs a task for each document of a bulk operation and reports a failure on that document; in a transaction the failure has undone the whole operation, so it is thrown. */
export const runForDocuments = async (
  req: PayloadRequest,
  result: BulkResult,
  tasks: readonly { id: DocumentId; run: () => Promise<unknown> }[]
): Promise<BulkResult> => {
  const isAtomic = await isInTransaction(req);
  const errors = [...result.errors];
  for (const { id, run } of tasks) {
    try {
      await run();
    } catch (error) {
      if (isAtomic) throw error;
      if (!errors.some((reported) => reported.id === id)) {
        const isPublic = error instanceof APIError && error.isPublic;
        errors.push({ id, isPublic, message: (error as Error).message });
      }
    }
  }
  const failed = new Set(errors.map(({ id }) => id));
  return { ...result, docs: result.docs.filter(({ id }) => !failed.has(id)), errors };
};
