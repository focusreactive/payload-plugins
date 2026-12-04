import type { SanitizedPermissions } from "payload";
import { describe, expect, it } from "vitest";

import { editableDocTarget } from "../../src/lib/docTarget";

const rights = (settings: Record<string, true>): SanitizedPermissions => ({
  collections: { settings: { fields: {}, ...settings } },
});

describe("another document clicked in the preview", () => {
  it("is not opened for a user who may not update it", () => {
    expect(editableDocTarget("settings:1", "header", rights({}))).toBeNull();
    expect(editableDocTarget("settings:1", "header", rights({ read: true }))).toBeNull();
    expect(editableDocTarget("settings:1", "header", undefined)).toBeNull();
  });

  it("is opened for a user who may update it, with a numeric id as a number", () => {
    expect(editableDocTarget("settings:1", "header", rights({ read: true, update: true }))).toEqual(
      { collectionSlug: "settings", id: 1, field: "header" }
    );
    expect(editableDocTarget("settings:abc", undefined, rights({ update: true }))?.id).toBe("abc");
  });
});
