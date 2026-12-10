import type { LocaleCode } from "../../../types/wire/primitives.js";
import type { DocumentRunState } from "../../../types/wire/DocumentRunState.js";
import type { RunState } from "../../../types/wire/RunState.js";
import { toClientErrorMessage } from "../../shared/http/index.js";

import { lastTouched } from "./runStatus.js";
import type { ReportedRun } from "./runStatus.js";

const isNewer = (candidate: ReportedRun, current: ReportedRun): boolean =>
  candidate.row.queuedAt !== current.row.queuedAt
    ? candidate.row.queuedAt > current.row.queuedAt
    : lastTouched(candidate.row) > lastTouched(current.row);

export function latestPerTargetLocale(runs: readonly ReportedRun[]): ReportedRun[] {
  const byLocale = new Map<string, ReportedRun>();
  for (const run of runs) {
    const current = byLocale.get(run.row.targetLng);
    if (!current || isNewer(run, current)) byLocale.set(run.row.targetLng, run);
  }
  return [...byLocale.values()];
}

function inProjectOrder(
  locales: Iterable<string>,
  configured: readonly LocaleCode[]
): LocaleCode[] {
  const covered = new Set(locales);
  const known = configured.filter((locale) => covered.has(locale));
  const rest = [...covered].filter((locale) => !configured.includes(locale)).sort();
  return [...known, ...rest];
}

function firstToFail(siblings: readonly ReportedRun[]): ReportedRun | undefined {
  const failed = siblings.filter((run) => run.status === "failed");
  return failed.sort((left, right) => {
    const settled = lastTouched(left.row).localeCompare(lastTouched(right.row));
    return settled === 0 ? left.row.targetLng.localeCompare(right.row.targetLng) : settled;
  })[0];
}

const failureOf = (run: ReportedRun): { message: string } => ({
  message: toClientErrorMessage(run.row.error ?? undefined),
});

type RunStateQuestion = {
  runs: readonly ReportedRun[];
  locale: LocaleCode;
  configuredLocales: readonly LocaleCode[];
};

/**
 * The run handle never crosses the wire: a locale carries the whole run's locales instead, because
 * cancel and retry act on the run, not on the locale.
 */
export function runStateOf({ runs, locale, configuredLocales }: RunStateQuestion): RunState | null {
  const mine = latestPerTargetLocale(runs).find((run) => run.row.targetLng === locale);
  if (!mine || mine.status === "completed") return null;

  const siblings = runs.filter((run) => run.row.handle === mine.row.handle);
  const covers = {
    locales: inProjectOrder(
      siblings.map((run) => run.row.targetLng),
      configuredLocales
    ),
    queuedAt: mine.row.queuedAt,
  };

  if (mine.status === "pending") return { status: "queued", ...covers };
  if (mine.status === "running") return { status: "running", ...covers };
  if (mine.status === "failed") return { status: "failed", ...covers, ...failureOf(mine) };

  const blamed = firstToFail(siblings);
  if (!blamed) return { status: "failed", ...covers, ...failureOf(mine) };
  return { status: "not-started", ...covers, failedLocale: blamed.row.targetLng };
}

export function documentRunStatusOf(
  rows: readonly ReportedRun[]
): DocumentRunState["status"] | null {
  if (rows.some((run) => run.status === "running")) return "running";
  if (rows.some((run) => run.status === "pending")) return "queued";
  if (rows.some((run) => run.status !== "completed")) return "failed";
  return null;
}

type DocumentRunQuestion = {
  newestRun: readonly ReportedRun[];
  runsInWindow: readonly ReportedRun[];
  configuredLocales: readonly LocaleCode[];
  mayAct: boolean;
};

export function documentRunStateOf({
  newestRun: rows,
  runsInWindow,
  configuredLocales,
  mayAct,
}: DocumentRunQuestion): DocumentRunState | null {
  const [first] = rows;
  if (!first || !runsInWindow.some((run) => run.row.handle === first.row.handle)) return null;

  const locales = inProjectOrder(
    rows.map((run) => run.row.targetLng),
    configuredLocales
  );
  const owed = rows.filter((run) => run.status !== "completed");
  const undelivered = locales.filter((locale) => owed.some((run) => run.row.targetLng === locale));
  const covers = { locales, queuedAt: first.row.queuedAt, undelivered, mayAct };

  const status = documentRunStatusOf(rows);
  if (status === "running") {
    const running = rows.find((run) => run.status === "running");
    if (running) return { status, ...covers, current: running.row.targetLng };
  }
  if (status === "queued") return { status, ...covers };

  const blamed = firstToFail(rows) ?? owed.find((run) => run.row.targetLng === undelivered[0]);
  if (!blamed) return null;
  return { status: "failed", ...covers, failedLocale: blamed.row.targetLng, ...failureOf(blamed) };
}
