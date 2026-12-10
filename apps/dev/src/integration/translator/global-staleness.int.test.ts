import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GlobalConfig } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const header: GlobalConfig = {
  slug: "header",
  fields: [{ name: "title", type: "text", localized: true }],
};

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({ globals: [header] });
});

afterAll(async () => {
  await booted.cleanup();
});

const stale = async () => {
  const res = await callEndpoint(booted.payload, "get", "/translator/global/:global_slug/stale", {
    routeParams: { global_slug: "header" },
  });
  return (res.data as { data: { locales: { target_lng: string; is_stale: boolean }[] } }).data
    .locales;
};

const setTitle = async (title: string) => {
  await booted.payload.updateGlobal({
    slug: "header" as never,
    locale: "en" as never,
    data: { title } as never,
  });
};

describe("the staleness of a translated global", () => {
  it("lists a locale after an edit of the source and clears it on dismiss", async () => {
    await setTitle("Hello");
    await callEndpoint(booted.payload, "post", "/translator/global/:global_slug/enqueue", {
      routeParams: { global_slug: "header" },
      body: { target_lng: ["de"] },
    });
    expect(await stale()).toEqual([expect.objectContaining({ target_lng: "de", is_stale: false })]);

    await setTitle("Hello again");
    expect(await stale()).toEqual([expect.objectContaining({ target_lng: "de", is_stale: true })]);

    const dismissed = await callEndpoint(
      booted.payload,
      "post",
      "/translator/global/:global_slug/stale/dismiss",
      { routeParams: { global_slug: "header" }, body: { target_lng: "de" } }
    );
    expect(dismissed.status).toBe(200);
    expect(await stale()).toEqual([expect.objectContaining({ target_lng: "de", is_stale: false })]);
  });
});
