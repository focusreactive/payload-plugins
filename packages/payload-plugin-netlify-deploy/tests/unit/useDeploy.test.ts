import { describe, expect, it, vi } from "vitest";

import { failureMessage, showsBuildLog } from "../../src/components/useDeploy";
import type { DeployCapabilities } from "../../src/types";

vi.mock("@payloadcms/ui", () => ({ toast: { error: vi.fn() }, useConfig: vi.fn() }));

const can = (viewLog: boolean): DeployCapabilities => ({
  viewStatus: true,
  viewLog,
  build: true,
  discard: true,
  publish: true,
});

describe("the build log", () => {
  it("is shown only to a user who may read logs, once the capabilities are known", () => {
    for (const stage of ["queued", "building", "failed"] as const) {
      expect(showsBuildLog(stage, can(true))).toBe(true);
      expect(showsBuildLog(stage, can(false))).toBe(false);
    }
    expect(showsBuildLog("building", null)).toBe(false);
  });
});

describe("a refused action", () => {
  it("reads as a sentence, not as the bare status text", () => {
    expect(failureMessage(403, "Forbidden")).toBe("You don't have permission to do this.");
  });

  it("keeps the server's own message for other failures", () => {
    expect(failureMessage(409, "A build of this site is already running")).toBe(
      "A build of this site is already running"
    );
    expect(failureMessage(undefined, undefined)).toBe("The request to Netlify failed.");
  });
});
