import { recordRequeued, type RunKey } from "./requeue";
import { healVerdict, recheck, findByDocuments, type Verdict } from "./retryable";
import { reopenJobs, type ReopenedHandle } from "./reopenJobs";
import type { ReopenAnswer, ReopenSeams } from "./reopenJob";
import type { World } from "./world";

export type Retryable = Extract<Verdict, { kind: "retryable" }>;

export type Final = "put_back" | "left_to_workflow" | "could_not" | "live" | "not_retryable";

export type HandleOutcome = {
  handle: string;
  docId: string;
  reopen: ReopenAnswer | null;
  requeueMatched: number | null;
  healAnswer: ReopenAnswer | null;
  healMatched: number | null;
  final: Final;
  windowMs: number | null;
};

export type ChunkSeams = {
  afterRecheck?: () => Promise<void>;
  afterReopen?: () => Promise<void>;
  afterRequeue?: () => Promise<void>;
  reopen?: ReopenSeams;
  verdicts?: Verdict[];
};

export type PhaseMs = { recheck: number; reopen: number; requeue: number; verify: number };

const NO_PHASES: PhaseMs = { recheck: 0, reopen: 0, requeue: 0, verify: 0 };

const covers = (matched: RunKey[] | null, expected: RunKey[]): boolean => {
  const got = new Set((matched ?? []).map((key) => key.targetLng));
  return expected.every((key) => got.has(key.targetLng));
};

async function heal(world: World, mine: Retryable, outcome: HandleOutcome): Promise<void> {
  const rows = await findByDocuments(world, [mine.docId]);
  const verdict = healVerdict(mine.handle, rows);
  if (verdict.kind !== "go") {
    outcome.final = verdict.kind;
    return;
  }
  const [answered] = await reopenJobs(world.payload, [mine.handle], {
    onlyIfStopped: true,
    concurrency: 1,
  });
  outcome.healAnswer = answered?.answer ?? null;
  if (answered?.answer === "already_running") {
    outcome.final = "left_to_workflow";
    return;
  }
  if (answered?.answer !== "reopened" && answered?.answer !== "already_open") {
    outcome.final = "could_not";
    return;
  }
  const matched =
    verdict.expected.length === 0
      ? []
      : await recordRequeued(world.payload, mine.handle, verdict.bound);
  outcome.healMatched = matched?.length ?? null;
  outcome.final = covers(matched, verdict.expected) ? "put_back" : "could_not";
}

function outcomeOf(verdict: Verdict): HandleOutcome {
  const handle = verdict.kind === "retryable" ? verdict.handle : "";
  const final: Final = verdict.kind === "retryable" ? "put_back" : verdict.kind;
  return {
    handle,
    docId: verdict.docId,
    reopen: null,
    requeueMatched: null,
    healAnswer: null,
    healMatched: null,
    final,
    windowMs: null,
  };
}

export async function putBackChunk(
  world: World,
  docIds: readonly string[],
  seams: ChunkSeams = {}
): Promise<{ outcomes: HandleOutcome[]; phases: PhaseMs }> {
  const phases = { ...NO_PHASES };
  const timed = async <Result>(phase: keyof PhaseMs, work: () => Promise<Result>) => {
    const started = performance.now();
    try {
      return await work();
    } finally {
      phases[phase] += performance.now() - started;
    }
  };

  const verdicts = seams.verdicts ?? (await timed("recheck", () => recheck(world, docIds)));
  const recheckedAt = performance.now();
  await seams.afterRecheck?.();

  const outcomes = verdicts.map(outcomeOf);
  const mine = verdicts.filter((verdict): verdict is Retryable => verdict.kind === "retryable");
  const answers: ReopenedHandle[] = await timed("reopen", () => {
    return reopenJobs(
      world.payload,
      mine.map((one) => one.handle),
      { onlyIfStopped: true, concurrency: 10, ...(seams.reopen ? { seams: seams.reopen } : {}) }
    );
  });
  await seams.afterReopen?.();

  for (const verdict of mine) {
    const outcome = outcomes.find((one) => one.handle === verdict.handle);
    const answer = answers.find((one) => one.handle === verdict.handle)?.answer ?? null;
    if (!outcome) continue;
    outcome.reopen = answer;
    if (answer !== "reopened" && answer !== "already_open") {
      outcome.final = answer === "already_running" ? "live" : "could_not";
      continue;
    }
    const matched = await timed("requeue", () => {
      return recordRequeued(world.payload, verdict.handle, verdict.bound);
    });
    outcome.requeueMatched = matched?.length ?? null;
    outcome.windowMs = performance.now() - recheckedAt;
    await seams.afterRequeue?.();
    if (!covers(matched, verdict.expected))
      await timed("verify", () => heal(world, verdict, outcome));
  }
  return { outcomes, phases };
}
