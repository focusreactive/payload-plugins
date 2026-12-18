import { vi } from "vitest";
import type { PayloadRequest } from "payload";

export type TransactionLog = string[];

export function aRequestWithATransaction(
  options: { transactions?: boolean; log?: TransactionLog } = {}
) {
  const { transactions = true, log = [] } = options;
  const db = transactions
    ? {
        beginTransaction: vi.fn(async () => {
          log.push("init");
          return 7;
        }),
        commitTransaction: vi.fn(async () => {
          log.push("commit");
        }),
        rollbackTransaction: vi.fn(async () => {
          log.push("kill");
        }),
      }
    : {};
  const req = {
    payload: { db },
    user: { id: "u1", collection: "users" },
  } as unknown as PayloadRequest;
  return { req, log };
}
