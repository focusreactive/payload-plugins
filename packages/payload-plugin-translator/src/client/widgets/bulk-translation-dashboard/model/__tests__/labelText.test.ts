import { describe, expect, it } from "vitest";

import { labelText } from "../labelText.js";

const i18n = { language: "de", fallbackLanguage: "en", t: () => "from t" };

describe("a collection label as text in the admin's language", () => {
  it("is a plain string as it is", () => {
    expect(labelText("Pages", i18n)).toBe("Pages");
  });

  it("is the admin language's entry of a record", () => {
    expect(labelText({ en: "Posts", de: "Beiträge" }, i18n)).toBe("Beiträge");
  });

  it("falls back to the fallback language when the admin language has no entry", () => {
    expect(labelText({ en: "Posts", fr: "Articles" }, i18n)).toBe("Posts");
  });

  it("is what a function label answers when called with the admin's i18n", () => {
    expect(labelText(({ t }: { t: () => string }) => t(), i18n)).toBe("from t");
  });

  it("is null for anything it cannot read as text", () => {
    expect(labelText(undefined, i18n)).toBeNull();
    expect(labelText({ fr: "Articles" }, i18n)).toBeNull();
    expect(labelText(() => 7, i18n)).toBeNull();
    expect(labelText("", i18n)).toBeNull();
  });
});
