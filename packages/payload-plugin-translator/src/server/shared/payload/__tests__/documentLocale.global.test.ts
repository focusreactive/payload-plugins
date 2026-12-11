import { describe, expect, it } from "vitest";

import { fetchDocumentLocale } from "../documentLocale.js";
import { payloadWithBoth } from "./fixtures/payloadWithBoth.js";

describe("fetchDocumentLocale — one locale of a document, by kind", () => {
  it("reads a collection document with findByID and never touches the global calls", async () => {
    const { payload, called, calls } = payloadWithBoth({ findByID: { id: "a", title: "T" } });

    const doc = await fetchDocumentLocale({
      payload,
      document: { kind: "collection", collection: "header", id: "a" },
      locale: "de",
    });

    expect(doc).toStrictEqual({ id: "a", title: "T" });
    expect(called("findByID")).toHaveLength(1);
    expect(called("findByID")[0]?.args).toMatchObject({
      collection: "header",
      id: "a",
      locale: "de",
      fallbackLocale: false,
    });
    expect(calls.map((c) => c.api)).toStrictEqual(["findByID"]);
  });

  it("reads a global with findGlobal, in that locale and with no fallback, and never touches a collection call", async () => {
    const { payload, called, calls } = payloadWithBoth({ findGlobal: { nav: [] } });

    const doc = await fetchDocumentLocale({
      payload,
      document: { kind: "global", global: "header" },
      locale: "de",
    });

    expect(doc).toStrictEqual({ nav: [] });
    expect(called("findGlobal")[0]?.args).toMatchObject({
      slug: "header",
      locale: "de",
      fallbackLocale: false,
      disableErrors: true,
    });
    expect(calls.map((c) => c.api)).toStrictEqual(["findGlobal"]);
  });

  it("reads a global as the caller when one is named, so the host's read rule decides", async () => {
    const { payload, called } = payloadWithBoth();
    const user = { id: "u1" };

    await fetchDocumentLocale({
      payload,
      document: { kind: "global", global: "header" },
      locale: "de",
      user,
    });

    expect(called("findGlobal")[0]?.args).toMatchObject({ overrideAccess: false, user });
  });

  it("reads a never-saved global under a rule that answers true as no translations yet", async () => {
    const { payload } = payloadWithBoth({ findGlobal: {} });

    const doc = await fetchDocumentLocale({
      payload,
      document: { kind: "global", global: "header" },
      locale: "de",
      user: { id: "u1" },
    });

    expect(doc).toStrictEqual({});
  });

  it("reads a never-saved global under a rule that answers a query as not found (never-saved)", async () => {
    const { payload } = payloadWithBoth({ findGlobal: null });

    const doc = await fetchDocumentLocale({
      payload,
      document: { kind: "global", global: "header" },
      locale: "de",
      user: { id: "u1" },
    });

    expect(doc).toBeNull();
  });

  it("reads the draft layer of a global that has drafts, as it does for a collection", async () => {
    const { payload, called } = payloadWithBoth();

    await fetchDocumentLocale({
      payload,
      document: { kind: "global", global: "header" },
      locale: "de",
    });

    expect(called("findGlobal")[0]?.args).toMatchObject({ draft: true });
  });
});
