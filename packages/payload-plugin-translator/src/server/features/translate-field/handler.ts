import type { PayloadRequest } from "payload";

import { getByPath, ServerResponse } from "../../shared/index.js";
import { translateContent } from "../../../core/translation-pipeline/index.js";
import { translatableFields } from "../../../core/domain/content-projection/translatableFields.js";
import { Locales } from "../../../core/domain/locales/index.js";
import { formatNumber } from "../../../core/kernel/utils/formatNumber.js";

import type {
  FieldTranslationNotice,
  FieldTranslationReason,
  FieldTranslationResult,
} from "../../../types/wire/field-translation.js";
import { FieldTranslationInputSchema, type FieldTranslationConfig } from "./model.js";
import { type FieldSubtreeResolution, resolveFieldSubtree } from "./resolveFieldSubtree.js";
import { translatableTextLength } from "./translatableTextLength.js";
import { refusalOfAnotherSource, reportRunOutcome } from "../_lib/index.js";
import { fetchDocumentLocale } from "../../shared/payload/documentLocale.js";
import { mayInitiate } from "../../shared/access/permission.js";

/**
 * The message names where the limit lives, never promises the document run will translate this
 * field: a run that divides its work still cannot divide one unbroken value.
 */
const tooLongMessage = (characters: number, limit: number, divides: boolean): string => {
  const measured = `This field holds ${formatNumber(characters)} characters of text, more than the ${formatNumber(limit)} this endpoint translates in one request.`;
  return divides
    ? `${measured} The document run divides its work across several calls and is not held to this limit, so translate the whole document instead.`
    : `${measured} Split the text into blocks, or shorten the field.`;
};

const noop = (
  level: FieldTranslationNotice["level"],
  reason: FieldTranslationReason,
  message: string
): FieldTranslationResult => ({
  status: "noop",
  notice: { level, reason, message },
});

const refusalOfResolution = (
  resolution: Exclude<FieldSubtreeResolution, { status: "resolved" }>,
  collectionSlug: string,
  fieldPath: string
): Response => {
  if (resolution.status === "not-found") {
    return ServerResponse.badRequest(
      `Field path "${fieldPath}" was not found in collection "${collectionSlug}"`
    );
  }
  if (resolution.status === "inside-blocks") {
    return ServerResponse.success(
      noop(
        "info",
        "block-unresolved",
        "Couldn't resolve the block for this field in the source document"
      )
    );
  }
  if (resolution.status === "localized-list-ancestor") {
    return ServerResponse.success(
      noop(
        "warning",
        "localized-list",
        "This field is inside a localized block — translate the whole document instead, so blocks stay aligned across locales"
      )
    );
  }
  if (resolution.status === "not-localized") {
    return ServerResponse.success(
      noop(
        "warning",
        "not-localized",
        "This field is not marked localized itself, so the translator leaves it alone — set `localized: true` on the field to translate it"
      )
    );
  }
  if (resolution.status === "not-translatable") {
    return ServerResponse.success(
      noop("info", "not-translatable", "Nothing to translate in this field")
    );
  }
  return ServerResponse.success(
    noop("info", "excluded", "This field is excluded from translation")
  );
};

const refusalOfLength = (
  characters: number,
  limit: number,
  divides: boolean
): Response | undefined => {
  if (characters > limit) {
    return ServerResponse.success(
      noop("warning", "too-long", tooLongMessage(characters, limit, divides))
    );
  }
  return undefined;
};

/**
 * `POST {basePath}/field`. Translates the **saved** value at `doc_id` in the original — the request
 * carries no value, so unsaved form edits are invisible — and writes nothing; the caller persists.
 * "Cannot translate" answers `200` with `status: "noop"` and a `reason`; a non-2xx status means the
 * request was not run at all — malformed, refused (`403`, which only a named caller can be), or
 * the document is gone.
 */
type FieldTranslation = (req: PayloadRequest) => Promise<Response>;

export class TranslateFieldHandler {
  private readonly config: FieldTranslationConfig;

  constructor(config: FieldTranslationConfig) {
    this.config = config;
  }

  handle: FieldTranslation = async (req) => {
    const parsed = FieldTranslationInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_slug, field_path, target_lng, doc_id } = parsed.data;

    const fields = this.config.schemaMap.get(collection_slug);
    if (!fields) {
      return ServerResponse.badRequest(
        `Collection "${collection_slug}" is not available for translation`
      );
    }

    const localization = req.payload?.config?.localization;
    const known = Locales.knownCodes(localization);
    if (!localization || !known) {
      return ServerResponse.badRequest(
        "Localization is not enabled in this Payload config; there is nothing to translate between"
      );
    }

    const original = localization.defaultLocale;
    const anotherSource = refusalOfAnotherSource(parsed.data.source_lng, original);
    if (anotherSource) return ServerResponse.badRequest(anotherSource);

    if (!known.has(target_lng)) {
      return ServerResponse.badRequest(
        `target_lng "${target_lng}" is not one of this project's configured locales`
      );
    }

    const mayTranslate = await mayInitiate({
      payload: req.payload,
      collection: collection_slug,
      id: doc_id,
      user: req.user,
    });
    if (!mayTranslate) return ServerResponse.forbidden();

    const sourceDoc = await fetchDocumentLocale({
      payload: req.payload,
      collection: collection_slug,
      id: doc_id,
      locale: original,
      user: req.user,
    });

    if (!sourceDoc) return ServerResponse.notFound();

    const sourceValue = getByPath(sourceDoc as Record<string, unknown>, field_path);

    const resolution = resolveFieldSubtree(fields, field_path, sourceValue, sourceDoc);

    if (resolution.status !== "resolved") {
      return refusalOfResolution(resolution, collection_slug, field_path);
    }

    const { walk, fieldTextLimit } = this.config;
    const content = translatableFields(resolution.sourceData, resolution.schema, walk);

    const tooLong = refusalOfLength(
      translatableTextLength(content),
      fieldTextLimit,
      // Truthiness, as `readCallBudget` reads it: a JS host passing `null` declares nothing.
      Boolean(this.config.translationProvider.capabilities?.callBudget)
    );
    if (tooLong) return tooLong;

    const translated = await translateContent({
      schema: resolution.schema,
      sourceData: resolution.sourceData,
      selection: content.map((field) => field.address),
      sourceLng: original,
      targetLng: target_lng,
      document: { collection: collection_slug, id: doc_id },
      translationProvider: this.config.translationProvider,
      ...walk,
      callPolicy: { mode: "single" },
    });

    if (!translated.sent) {
      return ServerResponse.success(
        noop("info", "nothing-translatable", "Nothing to translate in this field")
      );
    }

    reportRunOutcome(
      req.payload.logger,
      { collection: collection_slug, documentId: doc_id, targetLocale: target_lng },
      translated
    );

    const result: FieldTranslationResult = {
      status: "translated",
      value: translated.translatedData[resolution.fieldName],
    };
    return ServerResponse.success(result);
  };
}
