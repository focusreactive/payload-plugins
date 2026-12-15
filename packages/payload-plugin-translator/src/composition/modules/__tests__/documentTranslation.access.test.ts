import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../core/errors/index";
import type { DocumentTranslationAccess } from "../../../types/DocumentTranslationAccess.types";
import {
  everyoneInDocuments,
  fromJavaScript,
} from "../../../server/modules/plugin-config/__tests__/bootWith";
import { documentTranslation } from "../documentTranslation";

const RIGHTS = ["translateInBulk", "publish", "manageJobs"] as const;

const callWith = (value: unknown) => () =>
  documentTranslation(fromJavaScript<{ access: DocumentTranslationAccess }>(value));

const refusalOf = (attempt: () => unknown): Error => {
  try {
    attempt();
  } catch (error) {
    return error as Error;
  }
  throw new Error("the call did not throw");
};

describe("documentTranslation refuses a call that leaves a right unanswered", () => {
  it.each([
    ["no argument", undefined],
    ["an empty object", {}],
    ["no access", { access: undefined }],
    ["an empty access", { access: {} }],
  ])("%s", (_name, value) => {
    const error = refusalOf(callWith(value));

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect(error.message).toContain("documentTranslation({ access })");
    for (const right of RIGHTS) expect(error.message).toContain(right);
  });

  it.each(RIGHTS)("%s missing", (missing) => {
    const access = { ...everyoneInDocuments, [missing]: undefined };

    const error = refusalOf(callWith({ access }));

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect(error.message).toContain("documentTranslation({ access })");
    expect(error.message).toContain(missing);
    for (const answered of RIGHTS.filter((right) => right !== missing)) {
      expect(error.message).not.toContain(answered);
    }
  });

  it.each(
    RIGHTS.flatMap(
      (right) =>
        [
          [right, "yes"],
          [right, null],
        ] as const
    )
  )("%s set to %j", (right, value) => {
    const error = refusalOf(callWith({ access: { ...everyoneInDocuments, [right]: value } }));

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect(error.message).toContain(right);
  });
});

describe("documentTranslation accepts the old four-key object", () => {
  it("copies the three rights it asks and not translate", () => {
    const fourKeys = { translate: () => true, ...everyoneInDocuments };

    const built = documentTranslation({ access: fourKeys });

    expect(Object.keys(built.rights ?? {}).sort()).toEqual([
      "manageJobs",
      "publish",
      "translateInBulk",
    ]);
    expect(built.rights).not.toHaveProperty("translate");
  });
});
