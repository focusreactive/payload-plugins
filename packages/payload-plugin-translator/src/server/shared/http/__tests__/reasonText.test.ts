import { describe, expect, it } from "vitest";

import { REASONS } from "../../../../core/errors/failureReason.js";
import { GENERIC_TRANSLATION_ERROR, reasonText } from "../toClientErrorMessage.js";

const BANNED = [
  /server logs?/iu,
  /config/iu,
  /settings?/iu,
  /`/u,
  /access rules?/iu,
  /access functions?/iu,
];

const TELLS_WHAT_TO_DO = /try again|ask/iu;

const NEEDS_A_DEVELOPER = [
  "key-rejected",
  "schema-rejected",
  "model-no-structured-output",
  "model-unavailable",
  "translation-not-configured",
] as const;

describe("the editor texts", () => {
  for (const reason of REASONS) {
    describe(reason, () => {
      it("has a text", () => {
        expect(reasonText(reason).length).toBeGreaterThan(0);
      });

      it("uses none of the words an editor must not read", () => {
        for (const banned of BANNED) {
          expect(reasonText(reason)).not.toMatch(banned);
        }
      });

      it("tells the reader what to do", () => {
        expect(reasonText(reason)).toMatch(TELLS_WHAT_TO_DO);
      });
    });
  }

  it("gives every reason its own text", () => {
    const texts = REASONS.map((reason) => reasonText(reason));
    expect(new Set(texts).size).toBe(REASONS.length);
  });

  it("tells the reader to wait and try again when the service is rate limited", () => {
    expect(reasonText("rate-limited")).toMatch(/wait/iu);
    expect(reasonText("rate-limited")).toMatch(/try again/iu);
  });

  for (const reason of NEEDS_A_DEVELOPER) {
    it(`sends the reader of "${reason}" to a developer`, () => {
      expect(reasonText(reason)).toMatch(/developer/iu);
    });
  }

  describe("the fallback", () => {
    it("is answered for a row that kept no reason", () => {
      expect(reasonText(null)).toBe(GENERIC_TRANSLATION_ERROR);
    });

    it("differs from the text of every reason", () => {
      for (const reason of REASONS) {
        expect(reasonText(reason)).not.toBe(reasonText(null));
      }
    });

    it("uses none of the words an editor must not read", () => {
      for (const banned of BANNED) {
        expect(GENERIC_TRANSLATION_ERROR).not.toMatch(banned);
      }
    });

    it("tells the reader what to do", () => {
      expect(GENERIC_TRANSLATION_ERROR).toMatch(TELLS_WHAT_TO_DO);
    });
  });
});
