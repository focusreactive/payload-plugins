import type { SanitizedConfig } from "payload";

import {
  slugOf,
  storedKeyOf,
  type DocumentAddress,
} from "../../../core/domain/document-address/index";
import { Locales } from "../../../core/domain/locales/index";
import type { FieldLike } from "../../../core/kernel/field-traversal/index";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap";
import type { LocaleCode } from "../../../types/wire/primitives";
import { refusalOfAnotherSource } from "../_lib/index";
import type { FieldRequest } from "./model";

type LocalizationConfig = SanitizedConfig["localization"];

type Setting = { fields: FieldLike[]; original: LocaleCode };

export function settingFor(
  document: DocumentAddress,
  input: FieldRequest,
  schemaMap: CollectionSchemaMap,
  localization: LocalizationConfig | undefined
): Setting | { refusal: string } {
  const fields = schemaMap.get(storedKeyOf(document).slug);
  if (!fields) {
    const kind = document.kind === "global" ? "Global" : "Collection";
    return { refusal: `${kind} "${slugOf(document)}" is not available for translation` };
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
