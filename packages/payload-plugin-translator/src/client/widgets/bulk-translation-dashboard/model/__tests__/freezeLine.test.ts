import { describe, expect, it } from "vitest";

import type { FreezeOutcome, FreezeRun } from "../FreezeRun.types.js";
import { freezeLine } from "../freezeLine.js";

let clock = 0;
const run = (status: "pending" | "success" | "error", outcome?: FreezeOutcome): FreezeRun => ({
  pending: status === "pending",
  outcome: status === "error" ? { kind: "failed", totalDocs: 40, pageCount: 10 } : outcome,
  submittedAt: (clock += 1),
});

describe("the line a panel shows for its freezes", () => {
  it("says adding while any freeze is pending, whatever settled before", () => {
    const line = freezeLine(
      [run("success", { kind: "too-many", total: 900 }), run("pending")],
      500
    );

    expect(line).toBe("Adding…");
  });

  it("ignores a withdrawn freeze, pending or settled", () => {
    expect(freezeLine([run("success", { kind: "withdrawn" })], 500)).toBeNull();
    expect(freezeLine([run("pending", { kind: "withdrawn" })], 500)).toBeNull();
  });

  it("names the limit when the server says more match than one request may name", () => {
    const line = freezeLine([run("success", { kind: "too-many", total: 900 })], 500);

    expect(line).toBe(
      "900 documents match; a translation takes at most 500 at a time — narrow the filter"
    );
  });

  it("notes the drift when the read found a different number than the list showed", () => {
    const line = freezeLine(
      [run("success", { kind: "added", count: 37, total: 37, listed: 40 })],
      500
    );

    expect(line).toBe("Added 37 — the list showed 40; it has changed since");
  });

  it("says nothing for a freeze that added what the list showed", () => {
    const line = freezeLine(
      [run("success", { kind: "added", count: 40, total: 40, listed: 40 })],
      500
    );

    expect(line).toBeNull();
  });

  it("names a failure with the page's rows that were added anyway", () => {
    expect(freezeLine([run("error")], 500)).toBe(
      "Couldn't add all 40 — the 10 on this page were added"
    );
  });

  it("names a failure plainly when no row on the page was added with it", () => {
    const failed = run("success", { kind: "failed", totalDocs: 40, pageCount: 0 });

    expect(freezeLine([failed], 500)).toBe("Couldn't add all 40");
  });

  it("reads only the latest settled freeze", () => {
    const line = freezeLine(
      [run("error"), run("success", { kind: "added", count: 40, total: 40, listed: 40 })],
      500
    );

    expect(line).toBeNull();
  });
});
