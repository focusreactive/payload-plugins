import { describe, expect, it } from "vitest";

import {
  againName,
  directionText,
  translateName,
  translatingName,
  undoName,
} from "../fieldControlText.js";

describe("the field button's direction", () => {
  it("joins the two codes in upper case with an arrow", () => {
    expect(directionText("en", "es")).toBe("EN → ES");
  });

  it("keeps region codes whole", () => {
    expect(directionText("en-US", "zh-Hant")).toBe("EN-US → ZH-HANT");
  });
});

describe("the field control's names", () => {
  it("spells out the field and both locales on Translate", () => {
    expect(translateName("Title", "English", "Español")).toBe(
      "Translate Title from English into Español"
    );
  });

  it("names the field and the target while translating", () => {
    expect(translatingName("Title", "Español")).toBe("Translating Title into Español");
  });

  it("keeps the Undo and Again names", () => {
    expect(undoName("Title")).toBe("Undo translation of Title");
    expect(againName("Title", "English")).toBe("Translate Title again from English");
  });
});
