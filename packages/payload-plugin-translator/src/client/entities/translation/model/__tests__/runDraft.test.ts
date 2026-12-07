import { describe, expect, it } from "vitest";

import type { DocumentRunState } from "../../../../../types/wire/DocumentRunState.js";
import { draftUnder, emptyDraft, runKeyOf, withPickTicked, withTick } from "../runDraft.js";

const AT = "2026-12-07T09:00:00.000Z";
const LATER = "2026-12-07T10:00:00.000Z";
const pick = { selection: new Set(["title"]), answers: {} };

const run = (status: DocumentRunState["status"], queuedAt = AT): DocumentRunState => {
  const covers = { locales: ["de"], queuedAt, undelivered: ["de"] };
  if (status === "failed") return { status, ...covers, failedLocale: "de", message: "no" };
  if (status === "running") return { status, ...covers, current: "de" };
  return { status, ...covers };
};

describe("the run draft", () => {
  it("records a tick only where it departs from the row's default", () => {
    const unticked = withTick(emptyDraft(null), {
      locale: "de",
      ticked: false,
      defaultTicked: true,
    });
    const back = withTick(unticked, { locale: "de", ticked: true, defaultTicked: true });

    expect(unticked.tickOverrides).toEqual({ de: false });
    expect(back.tickOverrides).toEqual({});
  });

  it("ticks a row whose pick is edited", () => {
    const edited = withPickTicked(emptyDraft(null), { locale: "nl", pick, defaultTicked: false });

    expect(edited).toEqual({
      runKey: null,
      tickOverrides: { nl: true },
      editedPicks: { nl: pick },
    });
  });

  it("records no tick for an edited pick on a row ticked by default", () => {
    expect(
      withPickTicked(emptyDraft(null), { locale: "fr", pick, defaultTicked: true }).tickOverrides
    ).toEqual({});
  });

  it("keeps the pick when the row is unticked and ticked again", () => {
    const edited = withPickTicked(emptyDraft(null), { locale: "nl", pick, defaultTicked: false });
    const unticked = withTick(edited, { locale: "nl", ticked: false, defaultTicked: false });
    const again = withTick(unticked, { locale: "nl", ticked: true, defaultTicked: false });

    expect(unticked.editedPicks).toEqual({ nl: pick });
    expect(again).toEqual(edited);
  });

  it("starts over when the live run changes, and keeps everything while it does not", () => {
    const edited = withPickTicked(emptyDraft(null), { locale: "nl", pick, defaultTicked: false });

    expect(draftUnder(edited, null)).toBe(edited);
    expect(draftUnder(edited, AT)).toEqual(emptyDraft(AT));
    expect(draftUnder({ ...edited, runKey: AT }, LATER)).toEqual(emptyDraft(LATER));
  });
});

describe("the live run's key", () => {
  it("is the queued time of a queued or running run", () => {
    expect(runKeyOf(run("queued"))).toBe(AT);
    expect(runKeyOf(run("running", LATER))).toBe(LATER);
  });

  it("is null when no run is live", () => {
    expect(runKeyOf(null)).toBeNull();
    expect(runKeyOf(run("failed"))).toBeNull();
  });
});
