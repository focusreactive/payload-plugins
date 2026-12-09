import type { CollectionConfig } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

type DocumentRun = {
  status: string;
  locales: string[];
  undelivered: string[];
  failedLocale?: string;
};
type State = {
  run: DocumentRun | null;
  locales: { locale: string; run: { status: string } | null }[];
};

const docs: CollectionConfig = {
  slug: "docs",
  fields: [{ name: "title", type: "text", localized: true }],
};

describe("the document read carries its newest run once", () => {
  let ctx: TestPayload;
  let id: string;

  const translateInto = (locale: string) =>
    callEndpoint(ctx.payload, "post", "/translator/enqueue", {
      body: { target_lng: locale, collection_slug: "docs", collection_id: [id] },
    });

  const read = async (): Promise<State> => {
    const res = await callEndpoint(
      ctx.payload,
      "get",
      "/translator/document-state/:collection_slug/:collection_id",
      { routeParams: { collection_slug: "docs", collection_id: id } }
    );
    return (res.data as { data: State }).data;
  };

  beforeAll(async () => {
    ctx = await bootTestPayload({
      collections: [docs],
      onTranslate: () => {
        throw new Error("provider down");
      },
    });
    id = String(
      (await ctx.payload.create({ collection: "docs", locale: "en", data: { title: "Twice" } })).id
    );
    await translateInto("de");
    await translateInto("fr");
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it("shows the newest of two failed runs, not a mix of the two", async () => {
    const state = await read();

    expect(state.run).toMatchObject({
      status: "failed",
      locales: ["fr"],
      undelivered: ["fr"],
      failedLocale: "fr",
    });
  });

  it("keeps each locale's own run beside it", async () => {
    const state = await read();
    const runOf = (locale: string) => state.locales.find((one) => one.locale === locale)?.run;

    expect(runOf("de")?.status).toBe("failed");
    expect(runOf("fr")?.status).toBe("failed");
  });
});
