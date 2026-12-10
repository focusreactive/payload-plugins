import type {
  ContentState,
  DocumentTranslationState,
  LeafVerdict,
  LocaleRows,
  LocaleState,
  TreeNode,
} from "../../../../../../types/wire/DocumentTranslationState.js";
import type { EnqueueAssignmentBody } from "../../../../../../types/wire/ActionBodies.js";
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

export type SeededRun = { status: "queued" | "running" | "failed"; locales: readonly LocaleCode[] };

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
};

export type EnqueueOutcome = {
  queued: number;
  busy: DocumentId[];
  assignments: EnqueueAssignmentBody[];
};

export type RunNowOutcome = "started" | "already-running" | "unknown";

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

function documentRunFor({ status, locales, queuedAt }: Run, message: string): DocumentRunState {
  const [first] = locales;
  const covers = { locales, queuedAt, undelivered: locales };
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

  constructor(rules: WorldRules, now: () => IsoDateTime = () => new Date().toISOString()) {
    this.rules = rules;
    this.now = now;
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
    return {
      failed_window_ms: FAILED_WINDOW_MS,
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
    const outcome: EnqueueOutcome = { queued: 0, busy: [], assignments: [] };
    for (const id of ids) {
      const document = { collection, id };
      const key = this.seeded(document, locales);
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

  cancel(documents: readonly DocumentRef[]): void {
    for (const document of documents) {
      for (const run of this.runsOf(keyOf(document))) {
        if (isLive(run)) this.runs.delete(run.handle);
      }
    }
  }

  cancelCollection(collection: string): void {
    for (const run of [...this.runs.values()]) {
      if (isLive(run) && run.collection === collection) this.runs.delete(run.handle);
    }
  }

  runNow(document: DocumentRef): RunNowOutcome {
    const run = this.runsOf(keyOf(document)).at(-1);
    if (!run) return "unknown";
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
      queuedAt: this.now(),
      status: seeded.status,
    };
    this.nextHandle += 1;
    this.runs.set(run.handle, run);
    return run;
  }

  private newestRunOf(document: DocumentKey): DocumentRunState | null {
    const newest = this.runsOf(document).at(-1);
    return newest ? documentRunFor(newest, this.rules.failureMessage) : null;
  }

  private runsOf(document: DocumentKey): Run[] {
    return [...this.runs.values()].filter((run) => run.document === document);
  }

  private supersedeFailures(document: DocumentKey, targets: readonly LocaleCode[]): void {
    for (const run of this.runsOf(document)) {
      if (run.status === "failed" && run.locales.some((locale) => targets.includes(locale))) {
        this.runs.delete(run.handle);
      }
    }
  }

  private advance(document: DocumentKey): void {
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
