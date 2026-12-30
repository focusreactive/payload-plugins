import type { PayloadRequest } from "payload";

// Without transactions Payload leaves a promise of nothing here.
export const isInTransaction = async ({ transactionID }: PayloadRequest) =>
  Boolean(await transactionID);

/** Runs every task even when one fails, and then throws the first failure. In a transaction it stops at once: the failure has rolled back everything, and what follows would be saved outside it. */
export const runEach = async (
  req: PayloadRequest,
  tasks: readonly (() => Promise<unknown>)[]
): Promise<void> => {
  const isAtomic = await isInTransaction(req);
  const failures: unknown[] = [];
  for (const task of tasks) {
    try {
      await task();
    } catch (error) {
      if (isAtomic) throw error;
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
};
