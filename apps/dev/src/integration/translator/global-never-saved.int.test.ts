import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GlobalConfig, Where } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

let readRule: boolean | Where = true;

const header: GlobalConfig = {
  slug: "header",
  access: { read: () => readRule, update: () => true },
  fields: [{ name: "title", type: "text", localized: true }],
};

const ONLY_WHEN_SAVED: Where = { createdAt: { exists: true } };

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({ globals: [header] });
});

afterAll(async () => {
  await booted.cleanup();
});

const read = async () => {
  return await callEndpoint(
    booted.payload,
    "get",
    "/translator/global/:global_slug/document-state",
    {
      routeParams: { global_slug: "header" },
    }
  );
};

describe("the state of a global that was never saved, on a real Payload", () => {
  it("is the empty state, one row per target locale, under a read rule that answers true", async () => {
    readRule = true;

    const { status, data } = await read();

    expect(status).toBe(200);
    const state = (data as { data: { locales: { locale: string; content: { kind: string } }[] } })
      .data;
    expect(state.locales.map(({ locale }) => locale)).toEqual(["de", "fr", "es"]);
    expect(state.locales.every(({ content }) => content.kind === "empty")).toBe(true);
  });

  it("is a 404 under a read rule that answers a query, until the first save", async () => {
    readRule = ONLY_WHEN_SAVED;

    expect((await read()).status).toBe(404);

    await booted.payload.updateGlobal({
      slug: "header" as never,
      locale: "en" as never,
      data: { title: "Hello" } as never,
    });
    expect((await read()).status).toBe(200);
  });
});
