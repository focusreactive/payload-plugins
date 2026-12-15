import { describe, expect, it } from "vitest";

import { GENERIC_TRANSLATION_ERROR, reasonText } from "../../../shared/http/index.js";
import { reportedRuns } from "../runStatus.js";
import { documentRunStateOf, documentRunStatusOf } from "../runStateOf.js";

import { runRow } from "./fixtures/runRecordStore.js";

const QUEUED_AT = "2026-10-27T10:00:00.000Z";
const STARTED_AT = "2026-10-27T10:01:00.000Z";
const FIRST_SETTLED = "2026-10-27T10:02:00.000Z";
const LATER_SETTLED = "2026-10-27T10:03:00.000Z";

const LOCALES = ["en", "de", "fr", "es"];

type Rows = Parameters<typeof reportedRuns>[0];

const stateOf = (rows: Rows, inWindow: Rows = rows) =>
  documentRunStateOf({
    newestRun: reportedRuns(rows),
    runsInWindow: reportedRuns(inWindow),
    configuredLocales: LOCALES,
  });

const delivered = {
  outcome: "delivered" as const,
  startedAt: STARTED_AT,
  settledAt: FIRST_SETTLED,
};

describe("the document's run", () => {
  it("is none when the document has no newest run", () => {
    expect(stateOf([], [runRow()])).toBeNull();
  });

  it("is none when the windowed read shows no row of the newest run", () => {
    const failedLongAgo = runRow({ outcome: "failed", settledAt: FIRST_SETTLED });

    expect(stateOf([failedLongAgo], [runRow({ handle: "other" })])).toBeNull();
  });

  it("counts a delivered locale the windowed read left out", () => {
    const deliveredGerman = runRow({ targetLng: "de", ...delivered });
    const runningFrench = runRow({ targetLng: "fr", startedAt: STARTED_AT });

    expect(stateOf([deliveredGerman, runningFrench], [runningFrench])).toMatchObject({
      status: "running",
      locales: ["de", "fr"],
      undelivered: ["fr"],
    });
  });

  it("is queued, naming every locale in the project's order, while nothing has started", () => {
    const rows = [runRow({ targetLng: "es" }), runRow({ targetLng: "de" })];

    expect(stateOf(rows)).toStrictEqual({
      status: "queued",
      locales: ["de", "es"],
      queuedAt: QUEUED_AT,
      undelivered: ["de", "es"],
    });
  });

  it("is running, naming the locale being translated and only what is still owed", () => {
    const rows = [
      runRow({ targetLng: "de", ...delivered }),
      runRow({ targetLng: "fr", startedAt: STARTED_AT }),
      runRow({ targetLng: "es" }),
    ];

    expect(stateOf(rows)).toStrictEqual({
      status: "running",
      locales: ["de", "fr", "es"],
      queuedAt: QUEUED_AT,
      undelivered: ["fr", "es"],
      current: "fr",
    });
  });

  it("is none once every locale was delivered", () => {
    expect(
      stateOf([runRow({ ...delivered }), runRow({ targetLng: "fr", ...delivered })])
    ).toBeNull();
  });

  it("is failed at the locale that failed first by time, not first in the project's order", () => {
    const rows = [
      runRow({
        targetLng: "de",
        outcome: "failed",
        settledAt: LATER_SETTLED,
        error: "service-error",
      }),
      runRow({
        targetLng: "fr",
        outcome: "failed",
        settledAt: FIRST_SETTLED,
        error: "rate-limited",
      }),
      runRow({ targetLng: "es", outcome: "abandoned", settledAt: LATER_SETTLED }),
    ];

    expect(stateOf(rows)).toStrictEqual({
      status: "failed",
      locales: ["de", "fr", "es"],
      queuedAt: QUEUED_AT,
      undelivered: ["de", "fr", "es"],
      failedLocale: "fr",
      message: reasonText("rate-limited"),
    });
  });

  it("leaves a delivered locale out of what a failed run still owes", () => {
    const rows = [
      runRow({ targetLng: "de", ...delivered }),
      runRow({ targetLng: "fr", outcome: "failed", settledAt: FIRST_SETTLED }),
    ];

    expect(stateOf(rows)).toMatchObject({ status: "failed", undelivered: ["fr"] });
  });

  it("blames its first locale in the project's order when no locale failed, only gave up", () => {
    const rows = [
      runRow({ targetLng: "es", outcome: "abandoned", settledAt: FIRST_SETTLED }),
      runRow({ targetLng: "fr", outcome: "abandoned", settledAt: FIRST_SETTLED }),
    ];

    expect(stateOf(rows)).toMatchObject({
      status: "failed",
      failedLocale: "fr",
      message: GENERIC_TRANSLATION_ERROR,
    });
  });
});

describe("the status a run's rows show", () => {
  const statusOf = (rows: Rows) => documentRunStatusOf(reportedRuns(rows));

  it("is running when any row runs, even beside a pending one", () => {
    expect(
      statusOf([runRow({ targetLng: "de", startedAt: STARTED_AT }), runRow({ targetLng: "fr" })])
    ).toBe("running");
  });

  it("is queued when a row is pending, even beside a failed one", () => {
    expect(
      statusOf([
        runRow({ targetLng: "de", outcome: "failed", settledAt: FIRST_SETTLED }),
        runRow({ targetLng: "fr" }),
      ])
    ).toBe("queued");
  });

  it("is failed when a row is not delivered and none is pending or running", () => {
    expect(
      statusOf([
        runRow({ targetLng: "de", ...delivered }),
        runRow({ targetLng: "fr", outcome: "failed", settledAt: FIRST_SETTLED }),
      ])
    ).toBe("failed");
  });

  it("is failed for an abandoned row", () => {
    expect(statusOf([runRow({ outcome: "abandoned", settledAt: FIRST_SETTLED })])).toBe("failed");
  });

  it("is none when every row is delivered, every row is cancelled, or there is no row", () => {
    expect(statusOf([runRow(delivered)])).toBeNull();
    expect(statusOf([runRow({ outcome: "cancelled", settledAt: FIRST_SETTLED })])).toBeNull();
    expect(statusOf([])).toBeNull();
  });

  it("agrees with the document's run state for every case the document read has", () => {
    const cases: Rows[] = [
      [runRow({ targetLng: "de", startedAt: STARTED_AT })],
      [runRow({ targetLng: "de" })],
      [runRow({ targetLng: "de", outcome: "failed", settledAt: FIRST_SETTLED })],
      [runRow({ targetLng: "de", outcome: "abandoned", settledAt: FIRST_SETTLED })],
      [runRow({ targetLng: "de", ...delivered })],
    ];
    for (const rows of cases) {
      expect(statusOf(rows)).toBe(stateOf(rows)?.status ?? null);
    }
  });
});
