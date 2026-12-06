import type { SanitizedConfig } from "payload";

import { Locales } from "../../../core/domain/locales/index.js";
import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";
import { refusalOfAnotherSource } from "../_lib/index.js";
import type { FieldTranslationInput } from "./model.js";

type LocalizationConfig = SanitizedConfig["localization"];

type Setting = { fields: FieldLike[]; original: LocaleCode };

export function settingFor(
  input: FieldTranslationInput,
  schemaMap: CollectionSchemaMap,
  localization: LocalizationConfig | undefined
): Setting | { refusal: string } {
  const fields = schemaMap.get(input.collection_slug);
  if (!fields) {
    return { refusal: `Collection "${input.collection_slug}" is not available for translation` };
  }
  const known = Locales.knownCodes(localization);
  if (!localization || !known) {
    return {
      refusal:
        "Localization is not enabled in this Payload config; there is nothing to translate between",
    };
  }
  const original = localization.defaultLocale;
  const anotherSource = refusalOfAnotherSource(input.source_lng, original);
  if (anotherSource) return { refusal: anotherSource };
  if (!known.has(input.target_lng)) {
    return {
      refusal: `target_lng "${input.target_lng}" is not one of this project's configured locales`,
    };
  }
  return { fields, original };
}
