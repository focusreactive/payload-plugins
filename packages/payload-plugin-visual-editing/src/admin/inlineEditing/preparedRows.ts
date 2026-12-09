export const PREPARED_ROW_KEPT_MS = 60_000;

export type PreparedRows<Built> = {
  prepare(key: string, build: () => Promise<Built>): void;
  take(key: string): Promise<Built> | undefined;
};

type Kept<Built> = { built: Promise<Built>; until: number };

type Waiting<Built> = { key: string; build: () => Promise<Built> };

export function createPreparedRows<Built>(now: () => number = Date.now): PreparedRows<Built> {
  const kept = new Map<string, Kept<Built>>();
  let isBuilding = false;
  let waiting: Waiting<Built> | null = null;

  const forgetOld = () => {
    for (const [key, { until }] of kept) if (now() >= until) kept.delete(key);
  };

  const buildNext = () => {
    const waited = waiting;
    waiting = null;
    if (waited && !kept.has(waited.key)) start(waited);
  };

  const keepUntilBuilt = async (key: string, built: Promise<Built>) => {
    try {
      await built;
    } catch {
      kept.delete(key);
    }
    isBuilding = false;
    buildNext();
  };

  function start({ build, key }: Waiting<Built>) {
    isBuilding = true;
    const built = build();
    kept.set(key, { built, until: now() + PREPARED_ROW_KEPT_MS });
    void keepUntilBuilt(key, built);
  }

  return {
    prepare(key, build) {
      forgetOld();
      if (kept.has(key)) return;
      if (isBuilding) waiting = { build, key };
      else start({ build, key });
    },
    take(key) {
      forgetOld();
      if (waiting?.key === key) waiting = null;
      const taken = kept.get(key);
      kept.delete(key);
      return taken?.built;
    },
  };
}
