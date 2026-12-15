import type { Payload } from "payload";

type DbArgs = {
  collection?: string;
  id?: string | number;
  data?: Record<string, unknown>;
  where?: unknown;
};

type DbCall = (args: DbArgs) => Promise<unknown>;

const WRAPPED = ["updateMany", "updateJobs", "updateOne"] as const;

type Wrapped = (typeof WRAPPED)[number];

type Surface = Record<Wrapped, DbCall>;

export type WriteEvent = {
  call: Wrapped;
  collection: string;
  jobId: string | null;
  handle: string | null;
  keys: string[];
  start: number;
  end: number;
};

type Hold = {
  matches: (call: Wrapped, args: DbArgs) => boolean;
  entered: () => void;
  released: Promise<void>;
  taken: boolean;
};

export type HeldWrite = {
  entered: Promise<void>;
  release: () => void;
};

export type Probe = {
  events: WriteEvent[];
  hold(matches: (call: Wrapped, args: DbArgs) => boolean): HeldWrite;
};

export const JOBS = "payload-jobs";
export const RUNS = "translator-runs";

function handleOf(where: unknown): string | null {
  const clauses = (where as { and?: { handle?: { equals?: string } }[] } | undefined)?.and;
  return clauses?.[0]?.handle?.equals ?? null;
}

function collectionOf(call: Wrapped, args: DbArgs): string {
  return call === "updateJobs" ? JOBS : (args.collection ?? "");
}

export function holdsJobWrite(
  jobId: string,
  call: Wrapped,
  wanted?: (data: DbArgs["data"]) => boolean
) {
  return (seen: Wrapped, args: DbArgs): boolean => {
    if (seen !== call || collectionOf(seen, args) !== JOBS) return false;
    if (String(args.id) !== jobId) return false;
    return wanted ? wanted(args.data) : true;
  };
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  const pending: { resolve: () => void } = { resolve: () => undefined };
  const promise = new Promise<void>((resolve) => {
    pending.resolve = resolve;
  });
  return { promise, resolve: () => pending.resolve() };
}

export function installProbe(payload: Payload): Probe {
  const surface = payload.db as unknown as Surface;
  const events: WriteEvent[] = [];
  const holds: Hold[] = [];

  for (const call of WRAPPED) {
    const original = surface[call].bind(payload.db);
    surface[call] = async (args) => {
      const held = holds.find((one) => !one.taken && one.matches(call, args));
      if (held) {
        held.taken = true;
        held.entered();
        await held.released;
      }
      const start = performance.now();
      try {
        return await original(args);
      } finally {
        events.push({
          call,
          collection: collectionOf(call, args),
          jobId: args.id === undefined ? null : String(args.id),
          handle: handleOf(args.where),
          keys: Object.keys(args.data ?? {}),
          start,
          end: performance.now(),
        });
      }
    };
  }

  return {
    events,
    hold(matches) {
      const entered = deferred();
      const released = deferred();
      holds.push({
        matches,
        entered: entered.resolve,
        released: released.promise,
        taken: false,
      });
      return { entered: entered.promise, release: released.resolve };
    },
  };
}
