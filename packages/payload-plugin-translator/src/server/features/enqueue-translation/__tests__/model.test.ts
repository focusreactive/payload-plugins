import { describe, it, expect } from "vitest";

import { EnqueueDocumentInputSchema, EnqueueListInputSchema } from "../model.js";

const base = {
  collection_slug: "posts",
  collection_id: ["doc-1"],
};

const asked = (body: Record<string, unknown>) => {
  return EnqueueDocumentInputSchema.safeParse({ ...base, target_lng: "de", ...body });
};

describe("EnqueueDocumentInputSchema.target_lng", () => {
  it("accepts a single string target (back-compat, AC2)", () => {
    const r = EnqueueDocumentInputSchema.safeParse({ ...base, target_lng: "de" });
    expect(r.success).toBe(true);
  });

  it("accepts an array of targets (AC2)", () => {
    const r = EnqueueDocumentInputSchema.safeParse({ ...base, target_lng: ["de", "fr"] });
    expect(r.success).toBe(true);
  });

  it("rejects an empty array (empty multi-select, AC7 server side)", () => {
    const r = EnqueueDocumentInputSchema.safeParse({ ...base, target_lng: [] });
    expect(r.success).toBe(false);
  });

  it("rejects an empty string target", () => {
    const r = EnqueueDocumentInputSchema.safeParse({ ...base, target_lng: "" });
    expect(r.success).toBe(false);
  });

  it("rejects a missing target_lng", () => {
    const r = EnqueueDocumentInputSchema.safeParse({ ...base });
    expect(r.success).toBe(false);
  });
});

describe("EnqueueDocumentInputSchema — members that narrowed a run and no longer exist", () => {
  it.each([
    ["strategy", { strategy: "skip_existing" }],
    ["selection", { selection: ["title"] }],
    ["criteria", { criteria: ["stale"] }],
  ])("refuses `%s` rather than translating the whole document", (_name, body) => {
    const result = asked(body);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("filters");
  });

  it("refuses `source_lng` at any value, saying every translation is made from the default locale", () => {
    const result = asked({ source_lng: "en" });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("`source_lng` was removed");
    expect(result.error?.issues[0]?.message).toContain("localization.defaultLocale");
  });

  it("accepts the shape that replaced them", () => {
    expect(asked({ filters: [{ kind: "leaves", addresses: ["title"] }] }).success).toBe(true);
  });

  it("refuses an empty document id, which Payload would load as nothing and a role-based update rule would then grant", () => {
    const parsed = EnqueueDocumentInputSchema.safeParse({
      target_lng: ["de"],
      collection_slug: "posts",
      collection_id: [""],
    });

    expect(parsed.success).toBe(false);
  });
});

describe("the list options (rebuild, unlinked_lists)", () => {
  it("default to patching the target and skipping lists with no links", () => {
    const r = asked({});

    expect(r.success && { rebuild: r.data.rebuild, unlinked: r.data.unlinked_lists }).toEqual({
      rebuild: false,
      unlinked: "skip",
    });
  });

  it.each(["skip", "append", "replace", "rebuild"])("accept unlinked_lists %s", (answer) => {
    const r = asked({ unlinked_lists: answer });

    expect(r.success && r.data.unlinked_lists).toBe(answer);
  });

  it("accept rebuild", () => {
    const r = asked({ rebuild: true });

    expect(r.success && r.data.rebuild).toBe(true);
  });

  it("refuse an answer that is not one of the three", () => {
    expect(asked({ unlinked_lists: "guess" }).success).toBe(false);
  });

  it("are accepted by the list route too", () => {
    const list = (body: Record<string, unknown>) => {
      return EnqueueListInputSchema.safeParse({ ...base, target_lng: "de", ...body });
    };

    const rebuilt = list({ rebuild: true });
    const appended = list({ unlinked_lists: "append" });
    const replaced = list({ unlinked_lists: "replace" });

    expect(rebuilt.success && rebuilt.data.rebuild).toBe(true);
    expect(appended.success && appended.data.unlinked_lists).toBe("append");
    expect(replaced.success && replaced.data.unlinked_lists).toBe("replace");
  });
});

describe("a rebuild takes the whole document, so nothing beside it can narrow it", () => {
  it.each([
    ["filters", [{ kind: "rule", name: "stale" }]],
    ["unlinked_lists", "skip"],
    ["unlinked_lists", "append"],
    ["unlinked_lists", "replace"],
    ["unlinked_list_answers", {}],
    ["unlinked_list_answers", { sections: "replace" }],
  ])("refuses %s %j sent with it", (member, value) => {
    const r = asked({ rebuild: true, [member]: value });

    expect(r.success).toBe(false);
    expect(r.error?.issues.map((issue) => issue.message).join(" ")).toContain(member);
  });

  it.each([
    ["filters", [{ kind: "rule", name: "stale" }]],
    ["unlinked_lists", "rebuild"],
    ["unlinked_lists", "replace"],
  ])("is refused with %s on the list route too", (member, value) => {
    const r = EnqueueListInputSchema.safeParse({
      ...base,
      target_lng: "de",
      rebuild: true,
      [member]: value,
    });

    expect(r.success).toBe(false);
  });

  it("leaves the other members free when rebuild is false", () => {
    const r = asked({
      rebuild: false,
      filters: [{ kind: "rule", name: "stale" }],
      unlinked_lists: "append",
      unlinked_list_answers: { sections: "replace" },
    });

    expect(r.success).toBe(true);
  });
});

describe("the per-list answers (unlinked_list_answers)", () => {
  it("accept an answer per list address, append or replace", () => {
    const r = asked({ unlinked_list_answers: { sections: "append", "hero.faq": "replace" } });

    expect(r.success && r.data.unlinked_list_answers).toEqual({
      sections: "append",
      "hero.faq": "replace",
    });
  });

  it("refuse an answer that is neither", () => {
    expect(asked({ unlinked_list_answers: { sections: "skip" } }).success).toBe(false);
  });

  it("are refused by the list route, whose documents the editor has not seen", () => {
    const r = EnqueueListInputSchema.safeParse({
      ...base,
      target_lng: "de",
      unlinked_list_answers: { sections: "append" },
    });

    expect(r.success).toBe(false);
  });
});
