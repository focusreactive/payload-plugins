import { describe, it, expect } from "vitest";

import { resolveWorld } from "../../../../core/domain/world/index.js";

import {
  buildAutoTranslateTasks,
  filterPolicyToKnownLocales,
  makeCollectionPolicyResolver,
  normalizeAutoTranslateConfig,
  passesPublishGate,
  type NormalizedAutoTranslatePolicy,
} from "../AutoTranslate.policy.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";

const READS = { latest: "the latest read", published: "the published read" };
const FLAT = resolveWorld({ drafts: false, autosave: false }, READS);
const LAYERED = resolveWorld({ drafts: true, autosave: false }, READS);

const policy = (
  over: Partial<NormalizedAutoTranslatePolicy> = {}
): NormalizedAutoTranslatePolicy => {
  return {
    targets: ["de", "fr"],
    debounceMs: 0,
    ...over,
  };
};

describe("normalizeAutoTranslateConfig", () => {
  it("applies defaults (debounce 0)", () => {
    expect(normalizeAutoTranslateConfig({ targets: ["de"] })).toEqual({
      targets: ["de"],
      debounceMs: 0,
    });
  });

  it("keeps provided values", () => {
    expect(
      normalizeAutoTranslateConfig({
        targets: ["de"],
        debounceMs: 1000,
      })
    ).toEqual({ targets: ["de"], debounceMs: 1000 });
  });

  // Guards the call site (not just the shared primitive): a duplicate in config.targets must collapse
  // so one misconfigured [de, de] never enqueues two racing runs for the same (doc, locale).
  it("de-duplicates config targets", () => {
    expect(normalizeAutoTranslateConfig({ targets: ["de", "de", "fr"] }).targets).toEqual([
      "de",
      "fr",
    ]);
  });
});

describe("makeCollectionPolicyResolver", () => {
  it("resolves a configured slug, null otherwise", () => {
    const resolve = makeCollectionPolicyResolver(new Map([["posts", policy()]]));
    expect(resolve({ kind: "collection", collection: "posts", id: "1" })).toEqual(policy());
    expect(resolve({ kind: "collection", collection: "pages", id: "1" })).toBeNull();
  });

  it("keeps a collection and a global of one slug apart", () => {
    const resolve = makeCollectionPolicyResolver(
      new Map([
        ["header", policy({ targets: ["de"] })],
        ["global:header", policy({ targets: ["fr"] })],
      ])
    );

    expect(resolve({ kind: "collection", collection: "header", id: "1" })?.targets).toEqual(["de"]);
    expect(resolve({ kind: "global", global: "header" })?.targets).toEqual(["fr"]);
    expect(resolve({ kind: "global", global: "footer" })).toBeNull();
  });
});

describe("passesPublishGate", () => {
  it("no-drafts collection: any save qualifies", () => {
    expect(passesPublishGate({}, FLAT)).toBe(true);
    expect(passesPublishGate({ _status: "draft" }, FLAT)).toBe(true);
  });
  it("drafts collection: only a published doc qualifies", () => {
    expect(passesPublishGate({ _status: "published" }, LAYERED)).toBe(true);
    expect(passesPublishGate({ _status: "draft" }, LAYERED)).toBe(false);
    expect(passesPublishGate({}, LAYERED)).toBe(false);
  });
});

describe("filterPolicyToKnownLocales", () => {
  const known = new Set(["en", "de", "fr"]);

  it("keeps configured targets and reports the unknown ones", () => {
    const result = filterPolicyToKnownLocales(policy({ targets: ["de", "xx", "fr"] }), known, "en");
    expect(result.policy.targets).toEqual(["de", "fr"]);
    expect(result.droppedTargets).toEqual(["xx"]);
    expect(result.droppedOriginal).toBe(false);
  });

  it("drops the original from the targets and reports it", () => {
    const result = filterPolicyToKnownLocales(policy({ targets: ["en", "de"] }), known, "en");
    expect(result.policy.targets).toEqual(["de"]);
    expect(result.droppedTargets).toEqual([]);
    expect(result.droppedOriginal).toBe(true);
  });

  it("leaves a fully-valid policy untouched (no drops)", () => {
    const p = policy({ targets: ["de", "fr"] });
    const result = filterPolicyToKnownLocales(p, known, "en");
    expect(result.policy).toEqual(p);
    expect(result.droppedTargets).toEqual([]);
    expect(result.droppedOriginal).toBe(false);
  });
});

describe("buildAutoTranslateTasks", () => {
  it("builds one task per target, excluding the source locale", () => {
    const tasks = buildAutoTranslateTasks({
      policy: policy({ targets: ["en", "de", "fr"] }),
      document: { kind: "collection", collection: "posts", id: "1" },
      sourceLocale: "en",
      doc: { _status: "published" },
      world: LAYERED,
      now: 0,
    });
    expect(tasks.map((t) => t.targetLng)).toEqual(["de", "fr"]);
    expect(tasks[0]).toMatchObject({
      document: { kind: "collection", collection: "posts", id: "1" },
      sourceLng: "en",
      publishOnTranslation: true,
    });
    expect(tasks[0].waitUntil).toBeUndefined();
  });

  it("never asks for a rebuild or an answer for lists with no links: nobody is there to choose", () => {
    const tasks = buildAutoTranslateTasks({
      policy: policy(),
      document: { kind: "collection", collection: "posts", id: "1" },
      sourceLocale: "en",
      doc: {},
      world: FLAT,
      now: 0,
    });

    expect(tasks.map((task) => task.lists)).toEqual([DEFAULT_LIST_POLICY, DEFAULT_LIST_POLICY]);
  });

  it("sets waitUntil from debounceMs against the injected now", () => {
    const tasks = buildAutoTranslateTasks({
      policy: policy({ debounceMs: 5000 }),
      document: { kind: "collection", collection: "posts", id: "1" },
      sourceLocale: "en",
      doc: { _status: "published" },
      world: LAYERED,
      now: 1000,
    });
    expect(tasks[0].waitUntil).toEqual(new Date(6000));
  });
});
