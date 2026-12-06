import type { PayloadRequest, SanitizedConfig } from "payload";

import { getByPath, ServerResponse } from "../../shared/index.js";
import { translateContent } from "../../../core/translation-pipeline/index.js";
import { translatableFields } from "../../../core/domain/content-projection/translatableFields.js";
import { Locales } from "../../../core/domain/locales/index.js";
import { DEFAULT_LIST_POLICY } from "../../../core/domain/row-pairing/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";
import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";
import { formatNumber } from "../../../core/kernel/utils/formatNumber.js";

import type {
  FieldTranslationNotice,
  FieldTranslationReason,
  FieldTranslationResult,
} from "../../../types/wire/field-translation.js";
import {
  FieldTranslationInputSchema,
  type FieldTranslationConfig,
  type FieldTranslationInput,
} from "./model.js";
import { resolveFieldSubtree, segmentsOf } from "./resolveFieldSubtree.js";
import type { UnresolvedBecause } from "./ResolveFieldSubtree.types.js";
import { pairedSourcePath } from "./pairedSourcePath.js";
import type { UnpairedBecause } from "./PairedSourcePath.types.js";
import { translatableTextLength } from "./translatableTextLength.js";
import { refusalOfAnotherSource, reportRunOutcome } from "../_lib/index.js";
import { fetchDocumentLocale } from "../../shared/payload/documentLocale.js";
import { mayInitiate } from "../../shared/access/permission.js";

type LocalizationConfig = SanitizedConfig["localization"];

const TRANSLATE_THE_DOCUMENT = "Translate the document from the panel instead.";

const UNPAIRED: Readonly<Record<UnpairedBecause, string>> = {
  "no-link": `This block is not linked to a block of the original — it was added by hand or copied. ${TRANSLATE_THE_DOCUMENT}`,
  dangling: `The block of the original this one was translated from is gone. ${TRANSLATE_THE_DOCUMENT}`,
  claimed: `Another block is already linked to the same block of the original, so this one is a copy. ${TRANSLATE_THE_DOCUMENT}`,
  "type-differs": `This block is linked to a block of another type in the original. ${TRANSLATE_THE_DOCUMENT}`,
  unsaved: "Save the document first: this block isn't saved yet.",
};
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
): FieldTranslationResult => {
  return {
    status: "noop",
    notice: { level, reason, message },
  };
};

const UNRESOLVED: Readonly<Record<UnresolvedBecause, FieldTranslationResult>> = {
  "inside-blocks": noop(
    "info",
    "block-unresolved",
    "Couldn't resolve the block for this field in the source document"
  ),
  "not-localized": noop(
    "warning",
    "not-localized",
    "This field is not marked localized itself, so the translator leaves it alone — set `localized: true` on the field to translate it"
  ),
  "not-translatable": noop("info", "not-translatable", "Nothing to translate in this field"),
  excluded: noop("info", "excluded", "This field is excluded from translation"),
};

type Setting = { fields: FieldLike[]; original: LocaleCode };

function settingFor(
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

async function sourcePathOf(
  req: PayloadRequest,
  query: FieldTranslationInput & { fields: FieldLike[]; source: Record<string, unknown> }
) {
  const target = await fetchDocumentLocale({
    payload: req.payload,
    collection: query.collection_slug,
    id: query.doc_id,
    locale: query.target_lng,
    user: req.user,
  });
  return pairedSourcePath(query.fields, segmentsOf(query.field_path), {
    source: query.source,
    target: (target ?? {}) as Record<string, unknown>,
  });
}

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
 * `POST {basePath}/field`: translates the saved value in the original and writes nothing; the caller persists.
 * "Cannot translate" is `200` with `status: "noop"` and a `reason`. Any other status means nothing ran:
 * `400` malformed, `403` refused (a named user only), `404` document gone.
 */
export class TranslateFieldHandler {
  private readonly config: FieldTranslationConfig;

  constructor(config: FieldTranslationConfig) {
    this.config = config;
  }

  handle = async (req: PayloadRequest): Promise<Response> => {
    const parsed = FieldTranslationInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const input = parsed.data;
    const { collection_slug, field_path, target_lng, doc_id } = input;

    const setting = settingFor(input, this.config.schemaMap, req.payload?.config?.localization);
    if ("refusal" in setting) return ServerResponse.badRequest(setting.refusal);
    const { fields, original } = setting;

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
    const source = sourceDoc as Record<string, unknown>;

    const located = await sourcePathOf(req, { ...input, fields, source });
    if (located.kind === "unpaired") {
      return ServerResponse.success(noop("warning", "unpaired-row", UNPAIRED[located.because]));
    }

    const sourceValue = getByPath(source, located.path);

    const resolution = resolveFieldSubtree(fields, located.path, sourceValue, source);

    if (resolution.status === "not-found") {
      return ServerResponse.badRequest(
        `Field path "${field_path}" was not found in collection "${collection_slug}"`
      );
    }
    if (resolution.status !== "resolved") {
      return ServerResponse.success(UNRESOLVED[resolution.status]);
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
      lists: DEFAULT_LIST_POLICY,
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
