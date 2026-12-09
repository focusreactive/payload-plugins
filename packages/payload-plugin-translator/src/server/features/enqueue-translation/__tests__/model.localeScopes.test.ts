import { describe, it, expect } from "vitest";

import { EnqueueDocumentInputSchema, EnqueueListInputSchema } from "../model.js";

const asked = (body: Record<string, unknown>) => {
  return EnqueueDocumentInputSchema.safeParse({
    collection_slug: "posts",
    collection_id: ["doc-1"],
    target_lng: ["de", "fr"],
    ...body,
  });
};

const messagesOf = (result: ReturnType<typeof asked>): string => {
  return result.error?.issues.map((issue) => issue.message).join(" ") ?? "";
};

describe("a scope per target locale (locale_scopes)", () => {
  it("accepts a different scope for each locale and keeps them as sent", () => {
    const scopes = {
      de: {
        filters: [{ kind: "leaves", addresses: ["title"] }],
        unlinked_list_answers: { sections: "append" },
      },
      fr: { filters: [{ kind: "rule", name: "stale" }] },
    };

    const result = asked({ locale_scopes: scopes });

    expect(result.success && result.data.locale_scopes).toEqual(scopes);
  });

  it("accepts an empty entry, which asks for the whole document", () => {
    expect(asked({ locale_scopes: { de: {} } }).success).toBe(true);
  });

  it("accepts a single-string target naming the key", () => {
    expect(asked({ target_lng: "de", locale_scopes: { de: {} } }).success).toBe(true);
  });

  it("refuses a key that is not one of the requested targets, naming it", () => {
    const result = asked({ locale_scopes: { es: {} } });

    expect(result.success).toBe(false);
    expect(messagesOf(result)).toContain("es");
  });

  it("refuses an unknown member inside an entry", () => {
    const result = asked({ locale_scopes: { de: { rebuild: true } } });

    expect(result.success).toBe(false);
  });

  it.each([
    ["filters", [{ kind: "rule", name: "stale" }]],
    ["unlinked_list_answers", { sections: "replace" }],
  ])("refuses it beside the top-level %s, naming the member", (member, value) => {
    const result = asked({ locale_scopes: { de: {} }, [member]: value });

    expect(result.success).toBe(false);
    expect(messagesOf(result)).toContain(member);
  });

  it("refuses it beside rebuild", () => {
    const result = asked({ rebuild: true, locale_scopes: { de: {} } });

    expect(result.success).toBe(false);
    expect(messagesOf(result)).toContain("locale_scopes");
  });

  it("is refused by the list route", () => {
    const result = EnqueueListInputSchema.safeParse({
      collection_slug: "posts",
      collection_id: ["doc-1"],
      target_lng: "de",
      locale_scopes: { de: {} },
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message).join(" ")).toContain("locale_scopes");
  });

  it("leaves a body with the shared members only as it was", () => {
    const result = asked({
      filters: [{ kind: "rule", name: "stale" }],
      unlinked_list_answers: { sections: "replace" },
    });

    expect(result.success && result.data.locale_scopes).toBeUndefined();
  });
});
