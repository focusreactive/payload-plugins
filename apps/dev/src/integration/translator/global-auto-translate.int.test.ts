import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GlobalConfig } from "payload";
import { withAutoTranslate } from "@focus-reactive/payload-plugin-translator";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";

const RUNS = "translator-runs";
const PROVENANCE = "translator-provenance";

const fields: GlobalConfig["fields"] = [{ name: "title", type: "text", localized: true }];
const rule = { targets: ["de", "fr"] };

const plain: GlobalConfig = { slug: "auto-plain", fields };
const drafted: GlobalConfig = { slug: "auto-drafted", versions: { drafts: true }, fields };
const unwrapped: GlobalConfig = { slug: "auto-unwrapped", fields };

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({
    globals: [withAutoTranslate(plain, rule), withAutoTranslate(drafted, rule), unwrapped],
  });
});

afterAll(async () => {
  await booted.cleanup();
});

const save = async (slug: string, locale: string, data: Record<string, unknown>) => {
  await booted.payload.updateGlobal({
    slug: slug as never,
    locale: locale as never,
    data: data as never,
  });
};

const titleIn = async (slug: string, locale: string, draft = false) => {
  const found = (await booted.payload.findGlobal({
    slug: slug as never,
    locale: locale as never,
    fallbackLocale: false,
    draft,
    depth: 0,
  })) as Record<string, unknown>;
  return found.title ?? null;
};

const rowsOf = async (collection: string, slug: string) => {
  const found = await booted.payload.find({
    collection,
    where: { collectionSlug: { equals: `global:${slug}` } },
    pagination: false,
    limit: 200,
  });
  return found.docs as unknown as { targetLng?: string; targetLocale?: string }[];
};

describe("auto-translate on a global", () => {
  it("queues one run per target locale and writes each translation", async () => {
    await save("auto-plain", "en", { title: "Hello" });

    expect(await titleIn("auto-plain", "de")).toBe("de:Hello");
    expect(await titleIn("auto-plain", "fr")).toBe("fr:Hello");
    const runs = await rowsOf(RUNS, "auto-plain");
    expect(runs.map((row) => row.targetLng).sort()).toEqual(["de", "fr"]);
    const receipts = await rowsOf(PROVENANCE, "auto-plain");
    expect(receipts.map((row) => row.targetLocale).sort()).toEqual(["de", "fr"]);
  });

  it("starts no second wave from the translations' own writes", async () => {
    const before = booted.translateCount();
    await save("auto-plain", "en", { title: "Second" });

    expect(booted.translateCount() - before).toBe(2);
    expect((await rowsOf(RUNS, "auto-plain")).length).toBe(4);
  });

  describe("with drafts", () => {
    it("translates nothing for a draft save, and the runs follow a publish", async () => {
      await booted.payload.updateGlobal({
        slug: "auto-drafted" as never,
        locale: "en",
        draft: true,
        data: { title: "Draft text" } as never,
      });
      expect(await titleIn("auto-drafted", "de", true)).toBeNull();
      expect(await rowsOf(RUNS, "auto-drafted")).toHaveLength(0);

      await save("auto-drafted", "en", { title: "Draft text", _status: "published" });

      expect(await titleIn("auto-drafted", "de")).toBe("de:Draft text");
      expect(await titleIn("auto-drafted", "fr")).toBe("fr:Draft text");
    });

    it("queues nothing when the published content is unchanged", async () => {
      const before = booted.translateCount();

      await save("auto-drafted", "en", { title: "Draft text", _status: "published" });

      expect(booted.translateCount()).toBe(before);
    });
  });

  it("queues nothing for a global that is listed but not wrapped", async () => {
    await save("auto-unwrapped", "en", { title: "Plain" });

    expect(await titleIn("auto-unwrapped", "de")).toBeNull();
    expect(await rowsOf(RUNS, "auto-unwrapped")).toHaveLength(0);
  });
});
