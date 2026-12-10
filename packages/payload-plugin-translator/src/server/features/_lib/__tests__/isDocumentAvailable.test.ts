import type { Payload } from "payload";
import { describe, expect, it } from "vitest";

import { isDocumentAvailable } from "../isDocumentAvailable.js";
import { refusalOfUnavailable } from "../refusalOfUnavailable.js";

const managed = {
  collections: new Set(["posts", "pages"]),
  globals: new Set(["header", "pages"]),
};

describe("isDocumentAvailable", () => {
  it("looks a collection up among the collections only", () => {
    expect(isDocumentAvailable({ kind: "collection", collection: "posts", id: "1" }, managed)).toBe(
      true
    );
    expect(
      isDocumentAvailable({ kind: "collection", collection: "header", id: "1" }, managed)
    ).toBe(false);
  });

  it("looks a global up among the globals only", () => {
    expect(isDocumentAvailable({ kind: "global", global: "header" }, managed)).toBe(true);
    expect(isDocumentAvailable({ kind: "global", global: "posts" }, managed)).toBe(false);
  });

  it("answers for a global and a collection of one slug independently", () => {
    const onlyTheGlobal = { collections: new Set<string>(), globals: new Set(["pages"]) };

    expect(isDocumentAvailable({ kind: "global", global: "pages" }, onlyTheGlobal)).toBe(true);
    expect(
      isDocumentAvailable({ kind: "collection", collection: "pages", id: "1" }, onlyTheGlobal)
    ).toBe(false);
  });
});

const registered = {
  globals: { config: [{ slug: "header" }, { slug: "pages" }] },
} as unknown as Payload;

describe("refusalOfUnavailable", () => {
  it("lets an available document through", () => {
    expect(
      refusalOfUnavailable({ kind: "global", global: "header" }, managed, registered)
    ).toBeNull();
  });

  it("answers 400 for an unlisted collection, saying why", async () => {
    const refusal = refusalOfUnavailable(
      { kind: "collection", collection: "users", id: "1" },
      managed,
      registered
    );

    expect(refusal?.status).toBe(400);
    const body = (await refusal?.clone().json()) as { message: string };
    expect(body.message).toContain("not available for translation");
  });

  it("answers 404 for an unlisted global, with the message of a document that is not there", async () => {
    const refusal = refusalOfUnavailable({ kind: "global", global: "secret" }, managed, registered);
    const absent = refusalOfUnavailable({ kind: "global", global: "other" }, managed, registered);

    expect(refusal?.status).toBe(404);
    expect(await refusal?.json()).toEqual(await absent?.json());
  });

  it("answers 404 for a global that is listed but not registered with Payload", () => {
    const unregistered = { globals: { config: [] } } as unknown as Payload;

    expect(
      refusalOfUnavailable({ kind: "global", global: "header" }, managed, unregistered)?.status
    ).toBe(404);
  });
});
