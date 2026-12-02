import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, getByPath } from "../../shared/index.js";
import type { TranslatorGuard } from "../../shared/index.js";
import { translateContent } from "../../../core/translation-pipeline/index.js";
import { extractLocaleCodes } from "../../modules/auto-translate/index.js";
import type { LocalizationLike } from "../../modules/auto-translate/index.js";

import type {
  FieldTranslationNotice,
  FieldTranslationReason,
  FieldTranslationResult,
} from "../../../types/wire/field-translation.js";
import { MAX_FIELD_VALUE_BYTES } from "./model.js";
import type { FieldTranslationConfig, FieldTranslationInput } from "./model.js";
import { resolveFieldSubtree } from "./resolveFieldSubtree.js";
import { fetchSourceDocument } from "../../shared/payload/sourceDocument.js";
import { actingAs } from "../../shared/payload/acting.js";
import { mayWrite } from "../translate-document/translationPermission.js";

const byteLength = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value) ?? "").length;

const noop = (
  level: FieldTranslationNotice["level"],
  reason: FieldTranslationReason,
  message: string
): FieldTranslationResult => ({
  status: "noop",
  notice: { level, reason, message },
});

const answer = (result: FieldTranslationResult) => ({ data: result });

/**
 * `POST /translator/field`. Translates the **saved** value at `doc_id` in `source_lng` - the request
 * carries no value, so unsaved form edits are invisible — and writes nothing; the caller persists.
 * It still takes the right to edit the document in `target_lng`, since that is the only use of the
 * result and the translation is paid for. "Cannot translate" answers `200` with `status: "noop"`
 * and a `reason`; HTTP status is reserved for a bad or refused request.
 */
export class TranslateFieldHandler {
  constructor(private readonly config: FieldTranslationConfig & { guard: TranslatorGuard }) {}

  handle = async ({ input, req, principal }: PanelHandlerArgs<FieldTranslationInput>) => {
    const { collection_slug, field_path, target_lng, source_lng, doc_id } = input;

    const collection = collectionOf(this.config.guard, collection_slug);
    const fields = this.config.schemaMap.get(collection);
    if (!fields) throw new GuardError(400, "Unknown collection");

    const known = extractLocaleCodes(
      req.payload?.config?.localization as LocalizationLike | undefined
    );
    if (!known) {
      throw new GuardError(
        400,
        "Localization is not enabled; there is nothing to translate between"
      );
    }
    if (!known.has(source_lng) || !known.has(target_lng)) {
      throw new GuardError(400, "The locales must be among this project's locales");
    }
    if (source_lng === target_lng) {
      throw new GuardError(400, "The source and target locales must differ");
    }

    const acting = actingAs(req.payload, principal.user);
    const sourceDoc = await fetchSourceDocument({
      acting,
      collection,
      id: doc_id,
      locale: source_lng,
    });
    if (!sourceDoc) throw new GuardError(404, "Not Found");

    const writable = await mayWrite({
      acting,
      collection,
      id: doc_id,
      data: {},
      locale: target_lng,
    });
    if (!writable) throw new GuardError(403, "Forbidden");

    const sourceValue = getByPath(sourceDoc, field_path);

    if (byteLength(sourceValue) > MAX_FIELD_VALUE_BYTES) {
      throw new GuardError(413, `Field value exceeds the ${MAX_FIELD_VALUE_BYTES}-byte limit`);
    }

    const resolution = resolveFieldSubtree(fields, field_path, sourceValue, sourceDoc);

    if (resolution.status === "not-found") {
      throw new GuardError(400, "Unknown field path");
    }
    if (resolution.status === "inside-blocks") {
      return answer(
        noop(
          "info",
          "block-unresolved",
          "Couldn't resolve the block for this field in the source document"
        )
      );
    }
    if (resolution.status === "localized-list-ancestor") {
      return answer(
        noop(
          "warning",
          "localized-list",
          "This field is inside a localized block — translate the whole document instead, so blocks stay aligned across locales"
        )
      );
    }
    if (resolution.status === "not-translatable") {
      return answer(noop("info", "not-translatable", "Nothing to translate in this field"));
    }
    if (resolution.status === "excluded") {
      return answer(noop("info", "excluded", "This field is excluded from translation"));
    }

    const translated = await translateContent({
      schema: resolution.schema,
      sourceData: resolution.sourceData,
      sourceLng: source_lng,
      targetLng: target_lng,
      document: { collection, id: doc_id },
      translationProvider: this.config.translationProvider,
      inlineMarks: this.config.inlineMarks,
    });

    if (!translated) {
      return answer(noop("info", "nothing-translatable", "Nothing to translate in this field"));
    }

    const result: FieldTranslationResult = {
      status: "translated",
      value: translated.translatedData[resolution.fieldName],
    };
    return answer(result);
  };
}
