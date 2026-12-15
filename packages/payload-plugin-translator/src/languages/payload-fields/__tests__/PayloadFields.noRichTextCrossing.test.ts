import { describe, expect, it, vi } from "vitest";

import { collectTranslationTargets } from "../../../traversal/index";
import type { FieldLike } from "../../../core/kernel/field-traversal/index";
import { addressOf } from "../../__tests__/addresses";
import { PAYLOAD_FIELDS_ID, payloadFieldsLanguage } from "../PayloadFields.language";
import { sentTextsOf } from "../../../traversal/__tests__/fixtures/sentText";

const schema: FieldLike[] = [
  { type: "text", name: "title", localized: true },
  { type: "richText", name: "body", localized: true },
];

const document = () => ({
  title: "Hello",
  body: { root: { type: "root", children: [{ type: "text", text: "Prose" }] } },
});

describe("rich text, with no crossing configured", () => {
  it("declares no boundary, so nothing is handed to another language", () => {
    const language = payloadFieldsLanguage();
    const richTextField = schema[1] as FieldLike;

    expect(language.boundary(richTextField, { data: {}, source: {} }, document().body)).toBeNull();
  });

  it("reports the field rather than dropping it, and still collects its siblings", () => {
    const onSelectedWithoutText = vi.fn();
    const source = document();

    const { targets } = collectTranslationTargets({
      languages: [payloadFieldsLanguage()],
      entry: {
        languageId: PAYLOAD_FIELDS_ID,
        context: { fields: schema, data: document(), source },
      },
      onSelectedWithoutText,
    });

    expect(sentTextsOf(targets)).toEqual(["Hello"]);
    expect(onSelectedWithoutText).toHaveBeenCalledTimes(1);
    expect(addressOf(onSelectedWithoutText.mock.calls[0]?.[0] ?? [])).toBe("body");
  });
});
