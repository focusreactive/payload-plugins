import type { CollectionSlug } from "payload";

import { RUNS } from "../probe";
import { recordRequeued, type RunKey } from "../requeue";
import { round, rowsOfHandle, summarise, waitMicro, type RunRow, type World } from "../world";

const ITERATIONS = 2000;
const HANDLES = 20;
const SOLO_ITERATIONS = 200;
const LOCALES = ["fr", "es", "de"];

type Seed = {
  targetLng: string;
  outcome: string | null;
  settledAt: string | null;
  startedAt?: string | null;
};

async function seedRun(world: World, handle: string, docId: string, rows: Seed[]): Promise<void> {
  for (const row of rows) {
    await world.payload.create({
      collection: RUNS as CollectionSlug,
      overrideAccess: true,
      data: {
        handle,
        collectionSlug: "docs",
        collectionId: docId,
        sourceLng: "en",
        publishOnTranslation: false,
        queuedAt: new Date().toISOString(),
        startedAt: null,
        ...row,
      },
    });
  }
}

const at = (secondsAgo: number): string => {
  return new Date(Date.now() - secondsAgo * 1000).toISOString();
};

const outcomeOf = (rows: RunRow[], lng: string): string | null | undefined => {
  return rows.find((row) => row.targetLng === lng)?.outcome;
};

const lngs = (keys: RunKey[] | null) => {
  return (keys ?? []).map((key) => key.targetLng).sort();
};

async function whatItReports(world: World) {
  const handle = crypto.randomUUID();
  const other = crypto.randomUUID();
  const bound = at(50);
  await seedRun(world, handle, "r1", [
    { targetLng: "fr", outcome: "failed", settledAt: at(80) },
    { targetLng: "es", outcome: "abandoned", settledAt: bound },
    { targetLng: "it", outcome: "failed", settledAt: at(10) },
    { targetLng: "de", outcome: null, settledAt: null, startedAt: at(60) },
    { targetLng: "pl", outcome: "delivered", settledAt: at(90) },
  ]);
  await seedRun(world, other, "r2", [{ targetLng: "fr", outcome: "failed", settledAt: at(80) }]);

  const matched = await recordRequeued(world.payload, handle, bound);
  const none = await recordRequeued(world.payload, handle, bound);
  const rows = await rowsOfHandle(world, handle);
  const otherRows = await rowsOfHandle(world, other);

  return {
    matchedLocales: lngs(matched),
    returnsMatchedRows:
      JSON.stringify(lngs(matched)) === JSON.stringify(["es", "fr"]) &&
      rows
        .filter((row) => ["fr", "es"].includes(row.targetLng))
        .every((row) => row.outcome === null && row.settledAt === null),
    returnsEmptyArrayOnNoMatch: Array.isArray(none) && none.length === 0,
    leavesLaterAndDeliveredRows:
      outcomeOf(rows, "it") === "failed" &&
      outcomeOf(rows, "pl") === "delivered" &&
      rows.find((row) => row.targetLng === "de")?.startedAt !== null &&
      outcomeOf(otherRows, "fr") === "failed",
  };
}

async function resetRun(world: World, handle: string, settledAt: string): Promise<void> {
  await world.payload.db.updateMany({
    req: {},
    collection: RUNS as CollectionSlug,
    where: { handle: { equals: handle } },
    data: { outcome: "failed", settledAt, startedAt: null, error: null, attempts: null },
    returning: false,
  });
}

type Writer = "settle" | "start";

const WRITES: Record<Writer, () => Record<string, unknown>> = {
  settle: () => ({ outcome: "failed", settledAt: new Date().toISOString(), error: "failed again" }),
  start: () => ({
    startedAt: new Date().toISOString(),
    attempts: 1,
    settledAt: null,
    outcome: null,
    error: null,
  }),
};

async function writeRow(world: World, handle: string, targetLng: string, writer: Writer) {
  await world.payload.db.updateMany({
    req: {},
    collection: RUNS as CollectionSlug,
    where: { and: [{ handle: { equals: handle } }, { targetLng: { equals: targetLng } }] },
    data: WRITES[writer](),
    returning: false,
  });
}

const lostItsWrite = (row: RunRow | undefined, writer: Writer): boolean => {
  if (writer === "settle") return row?.outcome === null && row.settledAt === null;
  return row?.startedAt === null && row.outcome === null;
};

const POOL_DOCS = Array.from({ length: HANDLES }, (_, index) => `pool-${index}`);
const FAKE_DOCS = ["r1", "r2", ...POOL_DOCS];

async function seedPool(world: World): Promise<string[]> {
  const handles: string[] = [];
  for (let index = 0; index < HANDLES; index++) {
    const handle = crypto.randomUUID();
    handles.push(handle);
    await seedRun(
      world,
      handle,
      POOL_DOCS[index] ?? "",
      LOCALES.map((targetLng) => ({ targetLng, outcome: "failed", settledAt: at(100) }))
    );
  }
  return handles;
}

async function timedRequeue(world: World, handle: string, bound: string): Promise<number> {
  const started = performance.now();
  await recordRequeued(world.payload, handle, bound);
  return performance.now() - started;
}

async function soloTimes(world: World, handles: string[], bound: string): Promise<number[]> {
  const times: number[] = [];
  for (let index = 0; index < SOLO_ITERATIONS; index++) {
    const handle = handles[index % HANDLES] ?? "";
    await resetRun(world, handle, bound);
    times.push(await timedRequeue(world, handle, bound));
  }
  return times;
}

type Pool = { handles: string[]; bound: string; span: number };

async function againstAWriter(world: World, pool: Pool, writer: Writer) {
  const { handles, bound, span } = pool;
  const times: number[] = [];
  let clobbered = 0;
  for (let index = 0; index < ITERATIONS; index++) {
    const handle = handles[index % HANDLES] ?? "";
    const target = LOCALES[index % LOCALES.length] ?? "fr";
    await resetRun(world, handle, bound);
    const [ms] = await Promise.all([
      timedRequeue(world, handle, bound),
      (async () => {
        await waitMicro(Math.random() * span);
        await writeRow(world, handle, target, writer);
      })(),
    ]);
    times.push(ms);
    const row = (await rowsOfHandle(world, handle)).find((one) => one.targetLng === target);
    if (lostItsWrite(row, writer)) clobbered += 1;
  }
  return { times, clobbered };
}

export async function requeueScenario(world: World) {
  const reports = await whatItReports(world);
  const handles = await seedPool(world);
  const bound = at(100);
  const solo = summarise(await soloTimes(world, handles, bound));
  const span = Math.max(1, solo.p95Ms * 1.2);
  const loaded = await againstAWriter(world, { handles, bound, span }, "settle");
  const started = await againstAWriter(world, { handles, bound, span }, "start");
  await world.payload.delete({
    collection: RUNS as CollectionSlug,
    where: { collectionId: { in: FAKE_DOCS } },
  });

  return {
    ...reports,
    iterations: ITERATIONS,
    rowsPerRun: LOCALES.length,
    soloP50Ms: solo.p50Ms,
    soloP95Ms: solo.p95Ms,
    writerOffsetSpanMs: round(span),
    ...summarise(loaded.times),
    clobbered: loaded.clobbered,
    clobberedStart: started.clobbered,
    startP50Ms: summarise(started.times).p50Ms,
  };
}
