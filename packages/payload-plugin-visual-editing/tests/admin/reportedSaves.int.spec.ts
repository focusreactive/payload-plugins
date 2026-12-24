import { describe, expect, it } from "vitest";

import { createReportedSaves, SAVES_KEPT_PER_DOCUMENT } from "../../src/admin/reportedSaves";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const savedAt = (second: number): string =>
  new Date(Date.UTC(2026, 11, 7, 10, 0, second)).toISOString();

describe("the saves reported to the preview page", () => {
  it("hold a save once it is remembered", () => {
    const reported = createReportedSaves();
    expect(reported.isReported(PAGE, savedAt(1))).toBe(false);

    reported.remember(PAGE, savedAt(1));

    expect(reported.isReported(PAGE, savedAt(1))).toBe(true);
  });

  it("are told apart by the time the document was saved", () => {
    const reported = createReportedSaves();
    reported.remember(PAGE, savedAt(1));

    expect(reported.isReported(PAGE, savedAt(2))).toBe(false);
  });

  it("are told apart by the document saved", () => {
    const reported = createReportedSaves();
    reported.remember(PAGE, savedAt(1));

    expect(reported.isReported({ ...PAGE, docId: "8" }, savedAt(1))).toBe(false);
    expect(reported.isReported({ collectionSlug: "pages", kind: "global" }, savedAt(1))).toBe(
      false
    );
  });

  it("keep only the latest saves of a document", () => {
    const reported = createReportedSaves();
    for (let second = 0; second <= SAVES_KEPT_PER_DOCUMENT; second += 1) {
      reported.remember(PAGE, savedAt(second));
    }

    expect(reported.isReported(PAGE, savedAt(0))).toBe(false);
    expect(reported.isReported(PAGE, savedAt(1))).toBe(true);
    expect(reported.isReported(PAGE, savedAt(SAVES_KEPT_PER_DOCUMENT))).toBe(true);
  });

  it("keep the saves of each document apart from the others", () => {
    const reported = createReportedSaves();
    reported.remember(PAGE, savedAt(0));
    for (let second = 1; second <= SAVES_KEPT_PER_DOCUMENT; second += 1) {
      reported.remember({ ...PAGE, docId: "8" }, savedAt(second));
    }

    expect(reported.isReported(PAGE, savedAt(0))).toBe(true);
  });
});
