import { vi } from "vitest";
import type { PayloadRequest } from "payload";

import { inMemoryRunRecordStore } from "../../../modules/runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import { runRow } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { RunRecord } from "../../../modules/runs/index.js";

export const SINCE = new Date("2026-10-01T00:00:00.000Z");
export const CALLER = { id: "u1", collection: "users" };

const ZERO = Date.parse("2026-10-20T00:00:00.000Z");
export const at = (seconds: number): string => {
  return new Date(ZERO + seconds * 1000).toISOString();
};

export const world = {
  readable: null as Set<string> | null,
  manages: false,
  access: vi.fn(),
  visible: vi.fn(),
};

export const request = { payload: {}, user: CALLER } as unknown as PayloadRequest;

export const failure = (docId: string, over: Partial<RunRecord> = {}): RunRecord => {
  return runRow({
    collectionId: docId,
    handle: `run-${docId}`,
    outcome: "failed",
    startedAt: at(0),
    attempts: 1,
    queuedAt: at(0),
    settledAt: at(100),
    requesterId: CALLER.id,
    requesterCollection: CALLER.collection,
    ...over,
  });
};

export const supersededBy = (docId: string): RunRecord[] => {
  return [
    failure(docId),
    runRow({
      collectionId: docId,
      handle: `later-${docId}`,
      outcome: "delivered",
      queuedAt: at(50),
      settledAt: at(60),
      requesterId: CALLER.id,
      requesterCollection: CALLER.collection,
    }),
  ];
};

export const storeWith = (rows: RunRecord[]) => {
  const store = inMemoryRunRecordStore();
  store.rows.push(...rows);
  return store;
};

export const everyoneMayReadAndStart = (): void => {
  world.visible.mockReset().mockImplementation(async (_payload, _slug, ids: string[]) => {
    return new Set(ids.filter((id) => world.readable === null || world.readable.has(id)));
  });
  world.access.mockReset().mockImplementation(async ({ req, runs, mayManageJobs }: Asked) => {
    const manages = await mayManageJobs(req);
    const authorised: string[] = [];
    const refused: string[] = [];
    for (const run of runs) {
      const own = run.startedBy?.id === CALLER.id;
      const allowed = run.startedBy !== null && (own || manages);
      (allowed ? authorised : refused).push(run.handle);
    }
    return { authorised, refused };
  });
};

type Run = { handle: string; startedBy: { id: string; collection: string } | null };
type Asked = {
  req: PayloadRequest;
  runs: Run[];
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
};
