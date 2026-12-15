import type {
  ContentState,
  DocumentTranslationState,
  LeafVerdict,
  LocaleRows,
  LocaleState,
  TreeNode,
} from "../../../../../../types/wire/DocumentTranslationState.js";
import type {
  CollectionRetryResponse,
  EnqueueAssignmentBody,
} from "../../../../../../types/wire/ActionBodies.js";
import type {
  CollectionStatus,
  CollectionStatusEntry,
} from "../../../../../../types/wire/CollectionStatus.js";
import type {
  ListLocaleState,
  ListTranslationState,
} from "../../../../../../types/wire/ListTranslationState.js";
import type {
  DocumentId,
  IsoDateTime,
  LeafAddress,
  LocaleCode,
} from "../../../../../../types/wire/primitives.js";
import type { DocumentRunState } from "../../../../../../types/wire/DocumentRunState.js";
import type { RunState } from "../../../../../../types/wire/RunState.js";

import { leavesOf } from "./leavesOf.js";

export type DocumentRef = { collection: string; id: DocumentId };

export type WorldLocales = { source: LocaleCode; targets: readonly LocaleCode[] };

export type SeededRun = {
  status: "queued" | "running" | "failed";
  locales: readonly LocaleCode[];
  requester?: string | null;
  queuedAt?: IsoDateTime;
};

export type Actor = { name: string; manageJobs: boolean; mayUpdate: boolean };

export const OWNER: Actor = { name: "owner", manageJobs: false, mayUpdate: true };

export type DocumentSeed = {
  contents: Readonly<Record<LocaleCode, ContentState>>;
  run: SeededRun | null;
  rows?: Readonly<Record<LocaleCode, LocaleRows>>;
};

export type StubFixture = { tree: readonly TreeNode[]; excluded: readonly string[] };

export type WorldRules = {
  fixture: StubFixture;
  seed: (document: DocumentRef, targets: readonly LocaleCode[]) => DocumentSeed;
  runsFail: boolean;
  failureMessage: string;
  keepsRecords: boolean;
  holdsRuns?: boolean;
  /**
   * Off: the collection status leaves out `retry`, as it does when the runner cannot retry.
   */
  servesCancelAndRunNow?: boolean;
  actor?: Actor;
};

export type EnqueueOutcome = {
  queued: number;
  refused: DocumentId[];
  busy: DocumentId[];
  assignments: EnqueueAssignmentBody[];
};

export type RunNowOutcome = "started" | "already-running" | "unknown" | "refused";

export type CollectionDocumentState = Extract<DocumentTranslationState, { collection: string }>;

type DocumentKey = string;

type RunHandle = string;

type Run = {
  handle: RunHandle;
  collection: string;
  id: DocumentId;
  document: DocumentKey;
  source: LocaleCode;
  locales: readonly LocaleCode[];
  queuedAt: IsoDateTime;
  requester: string | null;
  status: SeededRun["status"];
};

const FAILED_WINDOW_MS = 24 * 60 * 60 * 1000;

const TASK_STATUS: Record<SeededRun["status"], CollectionStatusEntry["status"]> = {
  queued: "pending",
  running: "running",
  failed: "failed",
};

const keyOf = ({ collection, id }: DocumentRef): DocumentKey => {
  return `${collection}:${id}`;
};

const isLive = (run: Run): boolean => {
  return run.status === "queued" || run.status === "running";
};

const isFailed = (run: Run): boolean => {
  return run.status === "failed";
};

const latestRunCovering = (runs: readonly Run[], locale: LocaleCode): Run | undefined => {
  return [...runs].reverse().find((run) => run.locales.includes(locale));
};

function runStateFor(run: Run, locale: LocaleCode, message: string): RunState {
  const { locales, queuedAt } = run;
  if (run.status !== "failed") return { status: run.status, locales, queuedAt };

  const [failedLocale] = locales;
  if (locale === failedLocale) {
    return { status: "failed", locales, queuedAt, message };
  }
  return { status: "not-started", locales, queuedAt, failedLocale };
}

function mayCancel(run: Run, actor: Actor): boolean {
  if (!actor.mayUpdate) return false;
  return run.requester === actor.name || actor.manageJobs;
}

function mayRun(run: Run, actor: Actor): boolean {
  return run.requester !== null && mayCancel(run, actor);
}

function documentRunFor(run: Run, actor: Actor, message: string): DocumentRunState {
  const { status, locales, queuedAt } = run;
  const [first] = locales;
  const may = { run: mayRun(run, actor), cancel: isLive(run) && mayCancel(run, actor) };
  const covers = { locales, queuedAt, undelivered: locales, may };
  if (status === "queued") return { status, ...covers };
  if (status === "running") return { status, ...covers, current: first };
  return { status, ...covers, failedLocale: first, message };
}

function listContentOf(content: ContentState): ListLocaleState["content"] {
  if (content.kind === "empty") return { kind: "empty" };
  if (content.kind === "tracked") return { kind: "filled", translatedAt: content.translatedAt };
  return { kind: "filled", translatedAt: null };
}

/** Each read of a document answers first, then moves its live runs one step, so a test sees every state once. */
export class StubWorld {
  private readonly rules: WorldRules;
  private readonly now: () => IsoDateTime;
  private readonly contents = new Map<DocumentKey, Map<LocaleCode, ContentState>>();
  private readonly rows = new Map<DocumentKey, Map<LocaleCode, LocaleRows>>();
  private readonly runs = new Map<RunHandle, Run>();
  private nextHandle = 1;
  private actor: Actor;

  constructor(rules: WorldRules, now: () => IsoDateTime = () => new Date().toISOString()) {
    this.rules = rules;
    this.actor = rules.actor ?? OWNER;
    this.now = now;
  }

  actAs(actor: Actor): void {
    this.actor = actor;
  }

  settle(document: DocumentRef, status: SeededRun["status"]): void {
    for (const run of this.runsOf(keyOf(document))) run.status = status;
  }

  documentState(document: DocumentRef, locales: WorldLocales): CollectionDocumentState {
    const state: CollectionDocumentState = {
      collection: document.collection,
      id: document.id,
      sourceLocale: locales.source,
      tree: this.rules.fixture.tree,
      excluded: this.rules.fixture.excluded,
      locales: this.localeStates(document, locales),
      run: this.newestRunOf(keyOf(document)),
    };
    this.advance(keyOf(document));
    return state;
  }

  listState(
    collection: string,
    ids: readonly DocumentId[],
    locales: WorldLocales,
    countsUnmatched = false
  ): ListTranslationState {
    const docs = ids.map((id) => {
      const document = { collection, id };
      const row = {
        id,
        locales: this.localeStates(document, locales).map(
          ({ locale, content, run, rows }): ListLocaleState => ({
            locale,
            content: listContentOf(content),
            run,
            ...(countsUnmatched && listContentOf(content).kind === "filled"
              ? { unmatchedListCount: rows.unlinkedLists.length }
              : {}),
          })
        ),
      };
      this.advance(keyOf(document));
      return row;
    });
    return { collection, docs };
  }

  /**
   * A document is seeded on its first read, so `ids` are seeded here to show runs nobody has read yet.
   * Unlike the document and list reads, it moves no run on.
   */
  collectionStatus(
    collection: string,
    ids: readonly DocumentId[],
    locales: WorldLocales
  ): CollectionStatus {
    for (const id of ids) this.seeded({ collection, id }, locales);
    const runs = [...this.runs.values()].filter((run) => run.collection === collection);
    const failed = new Set(runs.filter(isFailed).map(({ id }) => id));
    return {
      failed_window_ms: FAILED_WINDOW_MS,
      ...(this.rules.servesCancelAndRunNow === false ? {} : { retry: { documents: failed.size } }),
      docs: runs.flatMap((run) =>
        run.locales.map((target_lng) => ({
          status: TASK_STATUS[run.status],
          collection_id: run.id,
          target_lng,
        }))
      ),
    };
  }

  enqueue(
    collection: string,
    ids: readonly DocumentId[],
    runTargets: readonly LocaleCode[],
    locales: WorldLocales
  ): EnqueueOutcome {
    const outcome: EnqueueOutcome = { queued: 0, refused: [], busy: [], assignments: [] };
    for (const id of ids) {
      const document = { collection, id };
      const key = this.seeded(document, locales);
      if (!this.actor.mayUpdate) {
        outcome.refused.push(id);
        continue;
      }
      if (this.runsOf(key).some(isLive)) {
        outcome.busy.push(id);
        continue;
      }

      this.supersedeFailures(key, runTargets);
      this.admit(document, locales.source, { status: "queued", locales: runTargets });
      outcome.queued += runTargets.length;
      outcome.assignments.push(
        ...runTargets.map((target) => ({
          collection_slug: collection,
          collection_id: id,
          target_lng: target,
        }))
      );
    }
    return outcome;
  }

  cancel(documents: readonly DocumentRef[]): DocumentId[] {
    const refused: DocumentId[] = [];
    for (const document of documents) {
      for (const run of this.runsOf(keyOf(document))) {
        if (!isLive(run)) continue;
        if (mayCancel(run, this.actor)) this.runs.delete(run.handle);
        else refused.push(document.id);
      }
    }
    return refused;
  }

  retryFailed(collection: string): CollectionRetryResponse {
    const failed = [...this.runs.values()].filter(
      (run) => run.collection === collection && isFailed(run)
    );
    for (const run of failed) run.status = "queued";
    return { queued: failed.length, skipped: 0, more: false };
  }

  cancelCollection(collection: string): void {
    for (const run of [...this.runs.values()]) {
      if (isLive(run) && run.collection === collection) this.runs.delete(run.handle);
    }
  }

  runNow(document: DocumentRef): RunNowOutcome {
    const run = this.runsOf(keyOf(document)).at(-1);
    if (!run) return "unknown";
    if (!mayRun(run, this.actor)) return "refused";
    if (run.status === "running") return "already-running";
    run.status = "running";
    return "started";
  }

  dismiss(document: DocumentRef, locale: LocaleCode, locales: WorldLocales): void {
    const contents = this.contents.get(this.seeded(document, locales));
    const content = contents?.get(locale);
    if (!contents || content?.kind !== "tracked") return;
    const rebased = Object.fromEntries(
      Object.entries(content.verdicts).map(([leaf, verdict]): [LeafAddress, LeafVerdict] => [
        leaf,
        verdict === "drifted" ? "current" : verdict,
      ])
    );
    contents.set(locale, { ...content, verdicts: rebased });
  }

  private localeStates(document: DocumentRef, locales: WorldLocales): LocaleState[] {
    const key = this.seeded(document, locales);
    const contents = this.contents.get(key);
    const runs = this.runsOf(key);

    return locales.targets.map((locale) => {
      const content = contents?.get(locale) ?? { kind: "empty" };
      const run = latestRunCovering(runs, locale);
      return {
        locale,
        content,
        run: run ? runStateFor(run, locale, this.rules.failureMessage) : null,
        rows: this.rows.get(key)?.get(locale) ?? { unlinkedLists: [], missingRows: [] },
      };
    });
  }

  private seeded(document: DocumentRef, locales: WorldLocales): DocumentKey {
    const key = keyOf(document);
    if (this.contents.has(key)) return key;

    const seed = this.rules.seed(document, locales.targets);
    this.contents.set(key, new Map(Object.entries(seed.contents)));
    this.rows.set(key, new Map(Object.entries(seed.rows ?? {})));
    if (seed.run) this.admit(document, locales.source, seed.run);
    return key;
  }

  private admit(document: DocumentRef, source: LocaleCode, seeded: SeededRun): Run {
    const run: Run = {
      handle: `stub-run-${this.nextHandle}`,
      collection: document.collection,
      id: document.id,
      document: keyOf(document),
      source,
      locales: seeded.locales,
      queuedAt: seeded.queuedAt ?? this.now(),
      requester: seeded.requester === undefined ? this.actor.name : seeded.requester,
      status: seeded.status,
    };
    this.nextHandle += 1;
    this.runs.set(run.handle, run);
    return run;
  }

  private newestRunOf(document: DocumentKey): DocumentRunState | null {
    const newest = this.runsOf(document).at(-1);
    return newest ? documentRunFor(newest, this.actor, this.rules.failureMessage) : null;
  }

  private runsOf(document: DocumentKey): Run[] {
    return [...this.runs.values()]
      .filter((run) => run.document === document)
      .sort((left, right) => left.queuedAt.localeCompare(right.queuedAt));
  }

  private supersedeFailures(document: DocumentKey, targets: readonly LocaleCode[]): void {
    for (const run of this.runsOf(document)) {
      if (run.status === "failed" && run.locales.some((locale) => targets.includes(locale))) {
        this.runs.delete(run.handle);
      }
    }
  }

  private advance(document: DocumentKey): void {
    if (this.rules.holdsRuns) return;
    for (const run of this.runsOf(document)) {
      if (run.status === "queued") run.status = "running";
      else if (run.status === "running") this.finish(run);
    }
  }

  private finish(run: Run): void {
    if (this.rules.runsFail) {
      run.status = "failed";
      return;
    }

    this.runs.delete(run.handle);
    const contents = this.contents.get(run.document);
    for (const locale of run.locales) {
      contents?.set(locale, this.translated(run.source));
      this.rows.get(run.document)?.delete(locale);
    }
  }

  private translated(source: LocaleCode): ContentState {
    if (!this.rules.keepsRecords) return { kind: "filled" };
    const verdicts = Object.fromEntries(
      leavesOf(this.rules.fixture.tree).map((leaf): [LeafAddress, LeafVerdict] => [leaf, "current"])
    );
    return { kind: "tracked", verdicts, translatedAt: this.now(), sourceLocale: source };
  }
}
