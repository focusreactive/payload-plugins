import { describe, expect, it } from "vitest";

import { collectionWords } from "../collectionWords.js";

describe("the words a collection is named by", () => {
  it("uses the collection's own labels in a sentence, never its slug", () => {
    const words = collectionWords({ singular: "Page", plural: "Pages" });

    expect(words.heading).toBe("Translate pages");
    expect(words.countedHeading(3)).toBe("Translate 3 pages");
    expect(words.countedHeading(1)).toBe("Translate 1 page");
    expect(words.counted(2)).toBe("2 pages");
    expect(words.plural).toBe("pages");
  });

  it("falls back to documents only when the collection has no label", () => {
    const words = collectionWords({ singular: null, plural: null });

    expect(words.heading).toBe("Translate documents");
    expect(words.counted(1)).toBe("1 document");
    expect(words.counted(4)).toBe("4 documents");
  });

  it("treats an empty label as none", () => {
    expect(collectionWords({ singular: "", plural: "" }).heading).toBe("Translate documents");
  });

  it("falls back for each label on its own", () => {
    const words = collectionWords({ singular: "Page", plural: null });

    expect(words.counted(1)).toBe("1 page");
    expect(words.counted(2)).toBe("2 documents");
  });

  it("keeps an acronym's capitals", () => {
    const words = collectionWords({ singular: "FAQ", plural: "FAQs" });

    expect(words.heading).toBe("Translate FAQs");
  });
});
