import { de } from "@payloadcms/translations/languages/de";
import { en } from "@payloadcms/translations/languages/en";
import { fr } from "@payloadcms/translations/languages/fr";
import { describe, expect, it } from "vitest";

import { mergeTranslations } from "../../src/translations/index";
import { createTranslator } from "../../src/translations/translate";

describe("visual editing translations", () => {
  it("layers project overrides over the bundled messages for each enabled admin language", () => {
    const supportedLanguages = { de, en, fr };
    const result = mergeTranslations(
      {
        fallbackLanguage: "fr",
        supportedLanguages,
        translations: {
          fr: {
            custom: { save: "Confirmer" },
            visualEditing: { "field.edit": "Éditer", "toggle.always": "Toujours visible" },
          },
        },
      },
      { fr: { "toggle.always": "Tout afficher" } }
    );

    expect(result.fallbackLanguage).toBe("fr");
    expect(result.supportedLanguages).toBe(supportedLanguages);
    expect(result.translations?.fr).toMatchObject({
      custom: { save: "Confirmer" },
      visualEditing: {
        "field.edit": "Éditer",
        "toggle.always": "Tout afficher",
        "toggle.hover": "Au survol",
      },
    });
    expect(result.translations?.de).toMatchObject({ visualEditing: { "field.edit": "Edit" } });
  });

  it("falls back per key and interpolates a document name as text", () => {
    const translate = createTranslator("fr", { "field.edit": "Éditer" });
    expect(translate("field.edit")).toBe("Éditer");
    expect(translate("save.draft", { name: "<Titre>" })).toContain("<Titre>");
    expect(createTranslator("de")("field.edit")).toBe("Edit");
  });
});
