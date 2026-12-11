import { describe, expect, it } from "vitest";

import {
  type BlockLike,
  projectFieldsToFieldLike,
} from "../../../core/kernel/field-traversal/index.js";
import { collectTranslationTargets } from "../../../traversal/index.js";
import { block, paragraph, text, tree } from "../../__tests__/fixtures/lexical.js";
import { payloadLexicalContent, payloadLexicalLanguage } from "../../payload-lexical/index.js";
import { PAYLOAD_FIELDS_ID, payloadFieldsLanguage } from "../index.js";

const cta: BlockLike = {
  slug: "cta",
  fields: [{ type: "text", name: "heading", localized: true }],
};

const schema = projectFieldsToFieldLike([{ type: "richText", name: "body", localized: true }]);

const unknownEmbedsMet = (body: unknown): string[] => {
  const met: string[] = [];
  const source = { body };
  collectTranslationTargets({
    languages: [
      payloadFieldsLanguage({
        crossings: [payloadLexicalContent()],
        blocks: [cta],
        onUnknownEmbed: (name) => met.push(name),
      }),
      payloadLexicalLanguage(),
    ],
    entry: {
      languageId: PAYLOAD_FIELDS_ID,
      context: { fields: schema, data: structuredClone(source), source },
    },
  });
  return met;
};

describe("an embed the host was not told about", () => {
  it("is reported by its name", () => {
    const body = tree(paragraph(text("Intro")), block({ blockType: "glossaryTerm", term: "Hi" }));

    expect(unknownEmbedsMet(body)).toEqual(["glossaryTerm"]);
  });

  it("is not reported when the host knows the block", () => {
    const body = tree(paragraph(text("Intro")), block({ blockType: "cta", heading: "Buy" }));

    expect(unknownEmbedsMet(body)).toEqual([]);
  });
});
