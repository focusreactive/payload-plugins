import { describe, expect, it, vi } from "vitest";

import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";

import { boot, endpointsOf, requestBy } from "./bootWith.js";

const WHEN_IT_FAILS =
  "Moving a route into a separately listed built-in module, or folding one into another, is a " +
  "major change unless the factory a host already lists keeps the route under the same right. " +
  "Edit this map only for an addition, or when the change is released as a major.";

type Pinned = Record<string, string>;

const DOCUMENT_TRANSLATION: Pinned = {
  "post /translator/enqueue": "translate",
  "post /translator/enqueue-list": "translateInBulk",
  "post /translator/run/:collection_slug/:collection_id": "translate",
  "delete /translator/cancel": "translate",
  "get /translator/document/:collection_slug/:collection_id": "translate",
  "get /translator/document-state/:collection_slug/:collection_id": "translate",
  "get /translator/collection/:collection_slug": "translate",
  "get /translator/list-state/:collection_slug": "translate",
  "post /translator/view-documents/:collection_slug": "translate",
};
const FIELD_TRANSLATION: Pinned = { "post /translator/field": "translate" };
const PROVENANCE: Pinned = {
  "get /translator/stale/:collection_slug/:collection_id": "translate",
  "post /translator/stale/dismiss": "translate",
};

/**
 * Every gate refuses, so a request stops at the route's guard and only the right that route names is recorded.
 */
async function rightsAskedBy(modules: TranslationModule[], provenance: boolean): Promise<Pinned> {
  const gates = {
    translate: vi.fn().mockReturnValue(false),
    translateInBulk: vi.fn().mockReturnValue(false),
    publish: vi.fn().mockReturnValue(false),
    manageJobs: vi.fn().mockReturnValue(false),
  };
  const config = await boot({ modules, provenance, access: gates as TranslatorAccess });
  const asked: Pinned = {};
  for (const endpoint of endpointsOf(config)) {
    Object.values(gates).forEach((gate) => gate.mockClear());
    await endpoint.handler(requestBy({ id: "ed", collection: "users" }));
    const names = Object.entries(gates)
      .filter(([, gate]) => gate.mock.calls.length > 0)
      .map(
        ([name, gate]) => `${name}${gate.mock.calls.length > 1 ? "x" + gate.mock.calls.length : ""}`
      );
    asked[`${endpoint.method} ${endpoint.path}`] = names.join(",");
  }
  return asked;
}

describe("the routes each built-in module serves, and the right each one asks", () => {
  it("documentTranslation", async () => {
    expect(await rightsAskedBy([documentTranslation()], false), WHEN_IT_FAILS).toEqual(
      DOCUMENT_TRANSLATION
    );
  });

  it("fieldTranslation", async () => {
    expect(await rightsAskedBy([fieldTranslation()], false), WHEN_IT_FAILS).toEqual(
      FIELD_TRANSLATION
    );
  });

  it("provenance, which comes with the `provenance` option", async () => {
    expect(await rightsAskedBy([], true), WHEN_IT_FAILS).toEqual(PROVENANCE);
  });

  it("says what moving a route costs", () => {
    expect(WHEN_IT_FAILS).toMatch(/major/);
    expect(WHEN_IT_FAILS).toMatch(/same right/);
  });
});
