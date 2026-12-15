import type { GlobalConfig } from "payload";
import { describe, expect, it, vi } from "vitest";

import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import type { DocumentTranslationAccess } from "../../../../types/DocumentTranslationAccess.types.js";
import type { TranslationModule } from "../TranslationModule.interface.js";

import { boot, endpointsOf, requestBy } from "./bootWith.js";

const WHEN_IT_FAILS =
  "Moving a route into a separately listed built-in module, or folding one into another, is a " +
  "major change unless the factory a host already lists keeps the route under the same right. " +
  "Edit this map only for an addition, or when the change is released as a major.";

type Pinned = Record<string, string>;

const TRANSLATE = "translator.translate";
const TRANSLATE_IN_BULK = "translator:document-translation.translateInBulk";

const DOCUMENT_TRANSLATION: Pinned = {
  "post /translator/enqueue": TRANSLATE,
  "post /translator/enqueue-list": TRANSLATE_IN_BULK,
  "post /translator/run/:collection_slug/:collection_id": TRANSLATE,
  "post /translator/retry/:collection_slug/:collection_id": TRANSLATE,
  "post /translator/retry/:collection_slug": TRANSLATE_IN_BULK,
  "delete /translator/cancel": TRANSLATE,
  "get /translator/document/:collection_slug/:collection_id": TRANSLATE,
  "get /translator/document-state/:collection_slug/:collection_id": TRANSLATE,
  "get /translator/collection/:collection_slug": TRANSLATE,
  "get /translator/list-state/:collection_slug": TRANSLATE,
  "post /translator/view-documents/:collection_slug": TRANSLATE,
};
const DOCUMENT_TRANSLATION_ON_GLOBALS: Pinned = {
  "post /translator/global/:global_slug/enqueue": TRANSLATE,
  "post /translator/global/:global_slug/run": TRANSLATE,
  "post /translator/global/:global_slug/retry": TRANSLATE,
  "delete /translator/global/:global_slug/cancel": TRANSLATE,
  "get /translator/global/:global_slug/document": TRANSLATE,
  "get /translator/global/:global_slug/document-state": TRANSLATE,
};
const PROVENANCE_ON_GLOBALS: Pinned = {
  "get /translator/global/:global_slug/stale": TRANSLATE,
  "post /translator/global/:global_slug/stale/dismiss": TRANSLATE,
};
const FIELD_TRANSLATION: Pinned = { "post /translator/field": TRANSLATE };
const FIELD_TRANSLATION_ON_GLOBALS: Pinned = {
  "post /translator/global/:global_slug/field": TRANSLATE,
};
const PROVENANCE: Pinned = {
  "get /translator/stale/:collection_slug/:collection_id": TRANSLATE,
  "post /translator/stale/dismiss": TRANSLATE,
};

/**
 * Every gate refuses, so a request stops at the route's guard and only the right that route names is recorded.
 */
async function rightsAskedBy(
  modules: (refusing: DocumentTranslationAccess) => TranslationModule[],
  provenance: boolean,
  onGlobals = false
): Promise<Pinned> {
  const header: GlobalConfig = { slug: "header", fields: [] };
  const refusing = () => vi.fn().mockReturnValue(false);
  const documentGates = {
    translateInBulk: refusing(),
    publish: refusing(),
    manageJobs: refusing(),
  };
  const gates = {
    [TRANSLATE]: refusing(),
    [TRANSLATE_IN_BULK]: documentGates.translateInBulk,
    "translator:document-translation.publish": documentGates.publish,
    "translator:document-translation.manageJobs": documentGates.manageJobs,
  };
  const config = await boot({
    modules: modules(documentGates),
    provenance,
    access: { translate: gates[TRANSLATE] },
    ...(onGlobals ? { globals: [header], host: { globals: [header] } } : {}),
  });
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
    expect(
      await rightsAskedBy((access) => [documentTranslation({ access })], false),
      WHEN_IT_FAILS
    ).toEqual(DOCUMENT_TRANSLATION);
  });

  it("fieldTranslation", async () => {
    expect(await rightsAskedBy(() => [fieldTranslation()], false), WHEN_IT_FAILS).toEqual(
      FIELD_TRANSLATION
    );
  });

  it("fieldTranslation, on a project that lists a global, adds the global's field route under the same right", async () => {
    expect(await rightsAskedBy(() => [fieldTranslation()], false, true), WHEN_IT_FAILS).toEqual({
      ...FIELD_TRANSLATION,
      ...FIELD_TRANSLATION_ON_GLOBALS,
    });
  });

  it("provenance, which comes with the `provenance` option", async () => {
    expect(await rightsAskedBy(() => [], true), WHEN_IT_FAILS).toEqual(PROVENANCE);
  });

  it("documentTranslation, on a project that lists a global, adds the global's routes under the same right", async () => {
    expect(
      await rightsAskedBy((access) => [documentTranslation({ access })], false, true),
      WHEN_IT_FAILS
    ).toEqual({ ...DOCUMENT_TRANSLATION, ...DOCUMENT_TRANSLATION_ON_GLOBALS });
  });

  it("provenance, on a project that lists a global, adds the global's staleness routes under the same right", async () => {
    expect(await rightsAskedBy(() => [], true, true), WHEN_IT_FAILS).toEqual({
      ...PROVENANCE,
      ...PROVENANCE_ON_GLOBALS,
    });
  });

  it("says what moving a route costs", () => {
    expect(WHEN_IT_FAILS).toMatch(/major/);
    expect(WHEN_IT_FAILS).toMatch(/same right/);
  });
});
