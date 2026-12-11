import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GlobalConfig } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const header: GlobalConfig = {
  slug: "header",
  fields: [
    {
      name: "nav",
      type: "array",
      localized: true,
      fields: [{ name: "label", type: "text", localized: true }],
    },
  ],
};

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({ globals: [header] });
});

afterAll(async () => {
  await booted.cleanup();
});

type Row = { id: string; label?: string };

const readNav = async (locale: string): Promise<Row[]> => {
  const doc = await booted.payload.findGlobal({
    slug: "header" as never,
    locale: locale as never,
    fallbackLocale: false,
    depth: 0,
  });
  return ((doc as { nav?: Row[] }).nav ?? []) as Row[];
};

const runDe = async () => {
  return await callEndpoint(booted.payload, "post", "/translator/global/:global_slug/enqueue", {
    routeParams: { global_slug: "header" },
    body: { target_lng: ["de"] },
  });
};

describe("two runs on a global with a list edit between them", () => {
  it("inserts the new row, carries the renamed row over and shows no unlinked-list note", async () => {
    await booted.payload.updateGlobal({
      slug: "header" as never,
      locale: "en" as never,
      data: { nav: [{ label: "Home" }] } as never,
    });
    expect((await runDe()).status).toBe(200);
    expect((await readNav("de")).map(({ label }) => label)).toEqual(["de:Home"]);

    const [home] = await readNav("en");
    await booted.payload.updateGlobal({
      slug: "header" as never,
      locale: "en" as never,
      data: { nav: [{ id: home?.id, label: "Start" }, { label: "About" }] } as never,
    });
    expect((await runDe()).status).toBe(200);

    expect((await readNav("de")).map(({ label }) => label)).toEqual(["de:Start", "de:About"]);
    const state = await callEndpoint(
      booted.payload,
      "get",
      "/translator/global/:global_slug/document-state",
      { routeParams: { global_slug: "header" } }
    );
    const de = (
      state.data as {
        data: { locales: { locale: string; rows?: { unlinkedLists: unknown[] } }[] };
      }
    ).data.locales.find(({ locale }) => locale === "de");
    expect(de?.rows?.unlinkedLists ?? []).toEqual([]);
  });
});
