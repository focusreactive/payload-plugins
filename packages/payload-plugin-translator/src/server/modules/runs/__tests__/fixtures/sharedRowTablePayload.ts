import { vi } from "vitest";
import type { Payload } from "payload";

import type { RunRecord } from "../../RunRecord.types.js";

export type StoredRow = RunRecord & { id: string };

type Query = Record<string, unknown>;

type FindArgs = { where?: Query; limit?: number; sort?: string; req?: unknown };

type UpdateArgs = {
  collection: string;
  where?: Query;
  id?: string | number;
  data: Partial<StoredRow>;
  returning?: boolean;
  req?: unknown;
};

export type RecordedWrite = {
  family: "payload.update" | "db.updateMany" | "db.updateOne";
  collection: string;
  data: Partial<StoredRow>;
  req: unknown;
};

export const storedRow = (over: Partial<StoredRow> = {}): StoredRow => {
  return {
    id: "row-0",
    handle: "run-1",
    sourceLng: "en",
    targetLng: "de",
    filters: null,
    lists: null,
    publishOnTranslation: true,
    requesterId: null,
    requesterCollection: null,
    queuedAt: "2026-10-26T10:00:00.000Z",
    collectionSlug: "posts" as RunRecord["collectionSlug"],
    collectionId: "d1",
    startedAt: null,
    settledAt: null,
    outcome: null,
    error: null,
    attempts: null,
    ...over,
  };
};

const isPresent = (value: unknown): boolean => {
  return value !== null && value !== undefined;
};

const operatorHolds = (value: unknown, operator: string, expected: unknown): boolean => {
  if (operator === "equals") {
    return (value ?? null) === (expected ?? null);
  }
  if (operator === "not_equals") {
    return (value ?? null) !== (expected ?? null);
  }
  if (operator === "in") {
    return (expected as unknown[]).includes(value);
  }
  if (operator === "not_in") {
    return !(expected as unknown[]).includes(value);
  }
  if (operator === "exists") {
    return isPresent(value) === (expected === true);
  }
  if (operator === "greater_than") {
    return isPresent(value) && (value as string | number) > (expected as string | number);
  }
  throw new Error(`the row table does not know the where operator "${operator}"`);
};

const matches = (row: StoredRow, where: Query | undefined): boolean => {
  if (where === undefined) {
    return true;
  }
  const columns: Record<string, unknown> = row;
  return Object.entries(where).every(([key, condition]) => {
    if (key === "and") {
      return (condition as Query[]).every((part) => {
        return matches(row, part);
      });
    }
    if (key === "or") {
      return (condition as Query[]).some((part) => {
        return matches(row, part);
      });
    }
    return Object.entries(condition as Query).every(([operator, expected]) => {
      return operatorHolds(columns[key], operator, expected);
    });
  });
};

const sortedBy = (rows: StoredRow[], sort: string | undefined): StoredRow[] => {
  if (sort === undefined) {
    return rows;
  }
  const descending = sort.startsWith("-");
  const key = descending ? sort.slice(1) : sort;
  const sign = descending ? -1 : 1;
  return [...rows].sort((a, b) => {
    const left: Record<string, unknown> = a;
    const right: Record<string, unknown> = b;
    return String(left[key]).localeCompare(String(right[key])) * sign;
  });
};

/**
 * One in-memory row table behind both ways Payload writes a row. `payload.update` reads a snapshot
 * of each matched row, merges `data` into it and writes every column back, the way Payload does.
 * `payload.db.updateMany` and `payload.db.updateOne` write only the keys in `data`, atomically,
 * matching `where` at the moment they apply.
 *
 * `during(inWindow, operation)` runs `operation` and lets `inWindow` commit in the gap of its first
 * write: after the snapshot read and before the write-back for `payload.update`, before the write
 * is applied for the column-level family. An operation that never writes gets `inWindow` after it.
 */
export const createSharedRowTable = () => {
  const table = new Map<string, StoredRow>();
  const writes: RecordedWrite[] = [];
  let armed: (() => Promise<unknown>) | null = null;
  let sequence = 0;

  const targetsOf = ({ id, where }: { id?: string | number; where?: Query }): StoredRow[] => {
    return [...table.values()].filter((row) => {
      return id === undefined ? matches(row, where) : row.id === String(id);
    });
  };

  const openWindow = async (): Promise<void> => {
    const pending = armed;
    armed = null;
    await pending?.();
  };

  const record = (family: RecordedWrite["family"], args: UpdateArgs): void => {
    writes.push({ family, collection: args.collection, data: args.data, req: args.req });
  };

  const payload = {
    find: vi.fn(async (args: FindArgs) => {
      const matched = sortedBy(targetsOf({ where: args.where }), args.sort).map((row) => {
        return { ...row };
      });
      const docs = args.limit ? matched.slice(0, args.limit) : matched;
      return { docs, totalDocs: matched.length };
    }),
    create: vi.fn(async ({ data }: { data: Partial<StoredRow> }) => {
      sequence += 1;
      const row = storedRow({ ...data, id: `row-${sequence}` });
      table.set(row.id, row);
      return { ...row };
    }),
    update: vi.fn(async (args: UpdateArgs) => {
      record("payload.update", args);
      const snapshots = targetsOf(args).map((row) => {
        return { ...row };
      });
      await openWindow();
      const written = snapshots.map((snapshot) => {
        const merged = { ...snapshot, ...args.data };
        table.set(merged.id, merged);
        return { ...merged };
      });
      return args.id === undefined ? { docs: written, errors: [] } : written[0];
    }),
    delete: vi.fn(async (args: { where?: Query; id?: string | number }) => {
      const removed = targetsOf(args);
      for (const row of removed) {
        table.delete(row.id);
      }
      return { docs: removed.map((row) => ({ ...row })), errors: [] };
    }),
    db: {
      updateMany: vi.fn(async (args: UpdateArgs) => {
        record("db.updateMany", args);
        await openWindow();
        const docs = targetsOf(args).map((row) => {
          Object.assign(row, args.data);
          return { ...row };
        });
        return args.returning === false ? undefined : docs;
      }),
      updateOne: vi.fn(async (args: UpdateArgs) => {
        record("db.updateOne", args);
        await openWindow();
        const [row] = targetsOf({ id: args.id });
        if (row === undefined) {
          return null;
        }
        Object.assign(row, args.data);
        return { ...row };
      }),
    },
  };

  return {
    payload: payload as unknown as Payload,
    writes,
    seed: (over: Partial<StoredRow> = {}): string => {
      sequence += 1;
      const row = storedRow({ ...over, id: over.id ?? `row-${sequence}` });
      table.set(row.id, row);
      return row.id;
    },
    rows: (): StoredRow[] => {
      return [...table.values()].map((row) => {
        return { ...row };
      });
    },
    row: (id: string): StoredRow => {
      const found = table.get(id);
      if (found === undefined) {
        throw new Error(`no row ${id} in the table`);
      }
      return { ...found };
    },
    during: async (
      inWindow: () => Promise<unknown>,
      operation: () => Promise<unknown>
    ): Promise<void> => {
      armed = inWindow;
      await operation();
      await openWindow();
    },
  };
};

export type SharedRowTable = ReturnType<typeof createSharedRowTable>;
