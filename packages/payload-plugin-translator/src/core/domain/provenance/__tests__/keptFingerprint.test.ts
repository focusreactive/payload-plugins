import { describe, expect, it } from "vitest";

import type { FieldFingerprints } from "../../content-projection/computeFieldFingerprints.js";
import type { ProvenanceReceipt } from "../ProvenanceStore.interface.js";
import { asHash } from "./fixtures/claims.js";
import { leafVerdicts } from "../leafVerdicts.js";
import { isRecordStale, keptFingerprint } from "../staleness.js";
import { UNANSWERED } from "../SourceFingerprint.js";

const hashed = (fields: Record<string, string>): FieldFingerprints =>
  Object.fromEntries(Object.entries(fields).map(([address, seed]) => [address, asHash(seed)]));

const receiptHolding = (
  sourceFingerprint: ProvenanceReceipt["sourceFingerprint"]
): ProvenanceReceipt => ({
  collectionSlug: "posts",
  documentId: "1",
  targetLocale: "de",
  sourceLocale: "en",
  sourceFingerprint,
  translatedAt: "2026-07-07T00:00:00.000Z",
});

describe("keptFingerprint", () => {
  it("re-bases a leaf whose source moved on the hash it has now", () => {
    const kept = keptFingerprint(hashed({ title: "1111" }), hashed({ title: "2222" }));

    expect(kept).toEqual(hashed({ title: "2222" }));
  });

  it("keeps a current leaf at its hash", () => {
    const kept = keptFingerprint(hashed({ title: "1111" }), hashed({ title: "1111" }));

    expect(kept).toEqual(hashed({ title: "1111" }));
  });

  it("leaves a leaf no run answered unanswered, so the locale stays behind", () => {
    const current = hashed({ title: "2222", body: "3333" });

    const kept = keptFingerprint({ title: asHash("1111"), body: UNANSWERED }, current);

    expect(kept).toEqual({ title: asHash("2222"), body: UNANSWERED });
    expect(leafVerdicts(kept, current).body).toBe("unanswered");
    expect(isRecordStale(receiptHolding(kept), current)).toBe(true);
  });

  it("gives a leaf the receipt never recorded no record, so it still reads as new", () => {
    const current = hashed({ title: "2222", subtitle: "4444" });

    const kept = keptFingerprint(hashed({ title: "1111" }), current);

    expect(kept).toEqual(hashed({ title: "2222" }));
    expect(leafVerdicts(kept, current).subtitle).toBe("unrecorded");
    expect(isRecordStale(receiptHolding(kept), current)).toBe(true);
  });

  it("drops a leaf the source no longer has, so nothing unexplained keeps the locale behind", () => {
    const current = hashed({ title: "1111" });

    const kept = keptFingerprint(hashed({ title: "1111", gone: "5555" }), current);

    expect(kept).toEqual(hashed({ title: "1111" }));
    expect(isRecordStale(receiptHolding(kept), current)).toBe(false);
  });

  it("gives a receipt with no per-leaf map the current hash of every leaf", () => {
    const current = hashed({ title: "2222", body: "3333" });

    const kept = keptFingerprint(null, current);

    expect(kept).toEqual(current);
    expect(isRecordStale(receiptHolding(kept), current)).toBe(false);
  });
});
