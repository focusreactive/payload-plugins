import { describe, expect, it } from "vitest";

import { refusalOfAnotherSource } from "../readLocales.js";

describe("refusalOfAnotherSource", () => {
  describe("lets the request go ahead", () => {
    it("when the request named no source", () => {
      expect(refusalOfAnotherSource(undefined, "en")).toBeNull();
    });

    it("when the request named exactly the project's default locale", () => {
      expect(refusalOfAnotherSource("en", "en")).toBeNull();
    });
  });

  describe("refuses", () => {
    it("a source that is another locale", () => {
      expect(refusalOfAnotherSource("de", "en")).toEqual(expect.any(String));
    });

    it("a source that differs from the default locale only in case", () => {
      expect(refusalOfAnotherSource("EN", "en")).toEqual(expect.any(String));
    });

    it("a source that is not a locale the project has, the same way", () => {
      expect(refusalOfAnotherSource("xx", "en")).toEqual(expect.any(String));
    });
  });

  describe("the refusal reads", () => {
    it("names the asked source in double quotes", () => {
      expect(refusalOfAnotherSource("de", "en")).toContain('"de"');
    });

    it("names the default locale in double quotes", () => {
      expect(refusalOfAnotherSource("de", "en")).toContain('"en"');
    });

    it("names a case-different source as written", () => {
      expect(refusalOfAnotherSource("EN", "en")).toContain('"EN"');
    });

    it("says the request may leave source_lng out", () => {
      expect(refusalOfAnotherSource("de", "en")).toContain("leave source_lng out");
    });
  });
});
