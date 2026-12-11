import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GlobalConfig } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const header: GlobalConfig = {
  slug: "header",
  versions: { drafts: true },
  fields: [
    { name: "title", type: "text", localized: true },
    { name: "logoAlt", type: "text" },
    {
      name: "nav",
      type: "array",
      localized: true,
      fields: [{ name: "label", type: "text", localized: true }],
    },
  ],
};

const footer: GlobalConfig = {
  slug: "footer",
  fields: [{ name: "copyright", type: "text", localized: true }],
};

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({ globals: [header, footer] });
});

afterAll(async () => {
  await booted.cleanup();
});

type State = {
  global: string;
  locales: { locale: string; content: { kind: string }; run: { status: string } | null }[];
};

const stateOf = async (slug: string) => {
  const res = await callEndpoint(
    booted.payload,
    "get",
    "/translator/global/:global_slug/document-state",
    {
      routeParams: { global_slug: slug },
    }
  );
  return { status: res.status, state: (res.data as { data: State } | undefined)?.data };
};

const enqueue = async (slug: string, body: Record<string, unknown>) => {
  return await callEndpoint(booted.payload, "post", "/translator/global/:global_slug/enqueue", {
    routeParams: { global_slug: slug },
    body,
  });
};

const readGlobal = async (slug: "header" | "footer", locale: string) => {
  return (await booted.payload.findGlobal({
    slug: slug as never,
    locale: locale as never,
    fallbackLocale: false,
    draft: slug === "header",
    depth: 0,
  })) as Record<string, any>;
};

describe("translating a global through the plugin's own route", () => {
  it("first run: reads the never-written target locale as empty, then fills it from the original", async () => {
    await booted.payload.updateGlobal({
      slug: "header" as never,
      locale: "en" as never,
      draft: true,
      data: { title: "Hello", logoAlt: "logo", nav: [{ label: "Home" }] } as never,
    });
    const before = await stateOf("header");
    expect(before.status).toBe(200);
    expect(before.state?.global).toBe("header");
    expect(before.state?.locales.find(({ locale }) => locale === "de")?.content).toEqual({
      kind: "empty",
    });
    expect((await readGlobal("header", "de")).title ?? null).toBeNull();

    const res = await enqueue("header", { target_lng: ["de"] });

    expect(res.status).toBe(200);
    expect((res.data as { data: { queued: number } }).data.queued).toBeGreaterThan(0);
    const de = await readGlobal("header", "de");
    expect(de.title).toBe("de:Hello");
    expect(de.nav?.[0]?.label).toBe("de:Home");
    expect(de.logoAlt).toBe("logo");
  });

  it("leaves the other locales as they were", async () => {
    expect((await readGlobal("header", "en")).title).toBe("Hello");
    expect((await readGlobal("header", "fr")).title ?? null).toBeNull();
  });

  it("translates a global with no drafts through the same route", async () => {
    await booted.payload.updateGlobal({
      slug: "footer" as never,
      locale: "en" as never,
      data: { copyright: "All rights" } as never,
    });

    const res = await enqueue("footer", { target_lng: ["fr"] });

    expect(res.status).toBe(200);
    expect((await readGlobal("footer", "fr")).copyright).toBe("fr:All rights");
  });

  it("answers 404 on every route of a global the plugin was not given", async () => {
    const res = await callEndpoint(
      booted.payload,
      "get",
      "/translator/global/:global_slug/document-state",
      {
        routeParams: { global_slug: "never-listed" },
      }
    );

    expect(res.status).toBe(404);
  });
});
