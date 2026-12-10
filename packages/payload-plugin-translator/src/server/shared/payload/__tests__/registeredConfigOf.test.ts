import { describe, expect, it } from "vitest";

import { registeredConfigOf } from "../registeredConfigOf.js";
import { payloadWithBoth } from "./fixtures/payloadWithBoth.js";

describe("registeredConfigOf — the one lookup for a document's registered config", () => {
  it("answers a collection from the collections and a global from the globals, though the slug is shared", () => {
    const { payload } = payloadWithBoth();

    const ofCollection = registeredConfigOf(payload, { kind: "collection", collection: "header" });
    const ofGlobal = registeredConfigOf(payload, { kind: "global", global: "header" });

    expect(ofCollection).toBe(payload.collections["header" as never].config);
    expect(ofGlobal).toBe(payload.globals.config[0]);
    expect(ofCollection).not.toBe(ofGlobal);
  });

  it("answers nothing for a global that is not registered, even when a collection has its slug", () => {
    const { payload } = payloadWithBoth({}, { global: false });

    expect(registeredConfigOf(payload, { kind: "global", global: "header" })).toBeUndefined();
  });

  it("answers nothing for a collection that is not registered, even when a global has its slug", () => {
    const { payload } = payloadWithBoth({}, { collection: false });

    expect(
      registeredConfigOf(payload, { kind: "collection", collection: "header" })
    ).toBeUndefined();
  });
});
