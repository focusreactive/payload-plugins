import { describe, expect, it } from "vitest";

import { reopenVerdict } from "../model/reopenVerdict.js";
import { aJob } from "./fixtures/aJob.js";

const FRESH = new Date().toISOString();
const STALE = "2020-01-01T00:00:00.000Z";

describe("reopenVerdict", () => {
  it("reads no job as not found", () => {
    expect(reopenVerdict(undefined)).toBe("not_found");
  });

  it("reads a completed job as already completed", () => {
    expect(reopenVerdict(aJob({ completedAt: FRESH, hasError: false }))).toBe("already_completed");
  });

  it("lets completed win over a job that also reads stopped", () => {
    expect(reopenVerdict(aJob({ completedAt: FRESH, hasError: true }))).toBe("already_completed");
  });

  it("reads a processing job as already running when its claim is fresh", () => {
    expect(reopenVerdict(aJob({ processing: true, hasError: false, updatedAt: FRESH }))).toBe(
      "already_running"
    );
  });

  it("reads a processing job as already running when its claim is stale", () => {
    expect(reopenVerdict(aJob({ processing: true, hasError: true, updatedAt: STALE }))).toBe(
      "already_running"
    );
  });

  it("reads a job with no error that is not processing as already open", () => {
    expect(reopenVerdict(aJob({ hasError: false, processing: false }))).toBe("already_open");
  });

  it("reads a missing processing flag as not processing", () => {
    expect(reopenVerdict(aJob({ hasError: false, processing: null }))).toBe("already_open");
    expect(reopenVerdict(aJob({ hasError: false, processing: undefined }))).toBe("already_open");
  });

  it("reads an errored job that is neither processing nor completed as stopped", () => {
    expect(reopenVerdict(aJob({ hasError: true, processing: false, completedAt: null }))).toBe(
      "stopped"
    );
  });
});
