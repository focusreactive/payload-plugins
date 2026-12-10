import { withFieldTranslation } from "@focus-reactive/payload-plugin-translator";
import type { CollectionConfig, GlobalConfig, Where } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const LINK = "translatorKitSource";

type Notice = { level: string; reason: string; message: string };
type Reply = { status: string; value?: unknown; notice?: Notice };
type Row = Record<string, unknown> & { id: string };
type Doc = { announcement?: string; secret?: string; nav?: Row[] };

let readRule: boolean | Where = true;
let mayUpdateGlobal = true;

const header: GlobalConfig = {
  slug: "header",
  access: { read: () => readRule, update: () => mayUpdateGlobal },
  fields: [
    { name: "announcement", type: "text", localized: true },
    withFieldTranslation({ name: "secret", type: "text", localized: true }, { exclude: true }),
    {
      name: "nav",
      type: "array",
      localized: true,
      fields: [{ name: "label", type: "text", localized: true }],
    },
  ],
};

const headerCollection: CollectionConfig = {
  slug: "header",
  access: { read: () => true, update: () => true },
  fields: [{ name: "announcement", type: "text", localized: true }],
};

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({
    fieldSurface: true,
    collections: [headerCollection],
    globals: [header],
  });
});

afterAll(async () => {
  await booted?.cleanup();
});

const writeGlobal = async (locale: string, data: Doc) => {
  await booted.payload.updateGlobal({
    slug: "header" as never,
    locale: locale as never,
    data: data as never,
  });
};

const readGlobal = async (locale: string): Promise<Doc> => {
  return (await booted.payload.findGlobal({
    slug: "header" as never,
    locale: locale as never,
    fallbackLocale: false,
    depth: 0,
  })) as unknown as Doc;
};

const every = ["en", "de", "fr", "es"] as const;

const translateField = async (fieldPath: string, target = "de") => {
  return await callEndpoint(booted.payload, "post", "/translator/global/:global_slug/field", {
    routeParams: { global_slug: "header" },
    body: { field_path: fieldPath, target_lng: target },
  });
};

const replyOf = (res: { status: number; data: unknown }): Reply => {
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  return (res.data as { data: Reply }).data;
};

describe("a global that was never saved", () => {
  it("is refused under a read rule that answers a query, as every global route does, and writes nothing", async () => {
    readRule = { createdAt: { exists: true } };

    const res = await translateField("announcement");

    expect(res.status).toBe(403);
    expect((await readGlobal("de")).announcement ?? null).toBeNull();
    readRule = true;
  });

  it("answers a notice under a read rule that answers true, and writes nothing", async () => {
    readRule = true;

    const res = await translateField("announcement");

    expect(res.status).toBeLessThan(500);
    expect(replyOf(res).status).toBe("noop");
    expect((await readGlobal("de")).announcement ?? null).toBeNull();
  });
});

describe("one localized field of a saved global", () => {
  beforeAll(async () => {
    await writeGlobal("en", {
      announcement: "Summer sale",
      secret: "Shh",
      nav: [{ label: "Home" }, { label: "About" }] as never,
    });
  });

  it("returns the translation for the target, writes nothing, and leaves the other locales alone", async () => {
    const before = await Promise.all(every.map(readGlobal));

    const reply = replyOf(await translateField("announcement"));

    expect(reply).toEqual({ status: "translated", value: "de:Summer sale" });
    const after = await Promise.all(every.map(readGlobal));
    expect(after).toEqual(before);
  });

  it("answers the excluded notice for a field marked exclude", async () => {
    const reply = replyOf(await translateField("secret"));

    expect(reply).toMatchObject({ status: "noop", notice: { reason: "excluded" } });
  });

  it("answers the unpaired notice for a row field in a locale never written", async () => {
    const reply = replyOf(await translateField("nav.0.label", "fr"));

    expect(reply).toMatchObject({ status: "noop", notice: { reason: "unpaired-row" } });
  });

  it("translates a row field from the paired source row after the original's list was edited", async () => {
    const [home, about] = (await readGlobal("en")).nav ?? [];
    await writeGlobal("de", {
      nav: [
        { label: "Über uns", [LINK]: about!.id },
        { label: "Start", [LINK]: home!.id },
      ] as never,
    });
    await writeGlobal("en", {
      nav: [
        { id: "inserted", label: "Shop" },
        { id: home!.id, label: "Home" },
        { id: about!.id, label: "About" },
      ] as never,
    });

    expect(replyOf(await translateField("nav.0.label"))).toEqual({
      status: "translated",
      value: "de:About",
    });
    expect(replyOf(await translateField("nav.1.label"))).toEqual({
      status: "translated",
      value: "de:Home",
    });
  });
});

describe("the access gates of the global's field route", () => {
  it("refuses 403 a user the global's update rule refuses, though the collection of the same slug allows it", async () => {
    mayUpdateGlobal = false;

    const res = await translateField("announcement");

    expect(res.status).toBe(403);
    mayUpdateGlobal = true;
  });

  it("answers 404 for a global the plugin does not list", async () => {
    const res = await callEndpoint(
      booted.payload,
      "post",
      "/translator/global/:global_slug/field",
      {
        routeParams: { global_slug: "footer" },
        body: { field_path: "announcement", target_lng: "de" },
      }
    );

    expect(res.status).toBe(404);
  });
});
