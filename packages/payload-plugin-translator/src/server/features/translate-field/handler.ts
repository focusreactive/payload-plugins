import type { PayloadRequest } from "payload";

import { getByPath, ServerResponse } from "../../shared/index.js";
import { GlobalAddressSchema } from "../../shared/validation/index.js";
import { translateContent } from "../../../core/translation-pipeline/index.js";
import { translatableFields } from "../../../core/domain/content-projection/translatableFields.js";
import { DEFAULT_LIST_POLICY } from "../../../core/domain/row-pairing/index.js";
import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";
import {
  documentWords,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";

import type { FieldTranslationResult } from "../../../types/wire/field-translation.js";
import {
  FieldTranslationGlobalInputSchema,
  FieldTranslationInputSchema,
  type FieldTranslationConfig,
  type FieldRequest,
} from "./model.js";
import { resolveFieldSubtree, segmentsOf } from "./resolveFieldSubtree.js";
import { pairedSourcePath } from "./pairedSourcePath.js";
import { translatableTextLength } from "./translatableTextLength.js";
import { refusalOfUnavailable, reportRunOutcome, routeAddress } from "../_lib/index.js";
import { noop, refusalOfLength, UNPAIRED, UNRESOLVED } from "./fieldNotices.js";
import { settingFor } from "./fieldSetting.js";
import { fetchDocumentLocale } from "../../shared/payload/documentLocale.js";
import { mayInitiate } from "../../shared/access/permission.js";

async function sourcePathOf(
  req: PayloadRequest,
  query: Pick<FieldRequest, "field_path" | "target_lng"> & {
    document: DocumentAddress;
    fields: FieldLike[];
    source: Record<string, unknown>;
  }
) {
  const target = await fetchDocumentLocale({
    payload: req.payload,
    document: query.document,
    locale: query.target_lng,
    user: req.user,
  });
  return pairedSourcePath(query.fields, segmentsOf(query.field_path), {
    source: query.source,
    target: (target ?? {}) as Record<string, unknown>,
  });
}

/**
 * Translates the saved value in the original and writes nothing; the caller persists.
 * "Cannot translate" is `200` with `status: "noop"` and a `reason`. Any other status means nothing ran:
 * `400` malformed, `403` refused (a named user only), `404` document gone.
 */
export class TranslateFieldHandler {
  private readonly config: FieldTranslationConfig;

  constructor(config: FieldTranslationConfig) {
    this.config = config;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const parsed = FieldTranslationInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_slug, doc_id, ...input } = parsed.data;
    return await this.translate(
      req,
      { kind: "collection", collection: collection_slug, id: doc_id },
      input
    );
  }

  async handleGlobal(req: PayloadRequest): Promise<Response> {
    const address = routeAddress(req, GlobalAddressSchema);
    if (!address.parsed) return address.refusal;

    const unavailable = refusalOfUnavailable(address.address, this.config.managed, req.payload);
    if (unavailable) return unavailable;

    const parsed = FieldTranslationGlobalInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    return await this.translate(req, address.address, parsed.data);
  }

  private async translate(
    req: PayloadRequest,
    document: DocumentAddress,
    input: FieldRequest
  ): Promise<Response> {
    const { field_path, target_lng } = input;

    const setting = settingFor(
      document,
      input,
      this.config.schemaMap,
      req.payload?.config?.localization
    );
    if ("refusal" in setting) return ServerResponse.badRequest(setting.refusal);
    const { fields, original } = setting;

    const mayTranslate = await mayInitiate({
      payload: req.payload,
      document,
      user: req.user,
    });
    if (!mayTranslate) return ServerResponse.forbidden();

    const sourceDoc = await fetchDocumentLocale({
      payload: req.payload,
      document,
      locale: original,
      user: req.user,
    });

    if (!sourceDoc) return ServerResponse.notFound();
    const source = sourceDoc as Record<string, unknown>;

    const located = await sourcePathOf(req, { ...input, document, fields, source });
    if (located.kind === "unpaired") {
      return ServerResponse.success(noop("warning", "unpaired-row", UNPAIRED[located.because]));
    }

    const sourceValue = getByPath(source, located.path);

    const resolution = resolveFieldSubtree(fields, located.path, sourceValue, source);

    if (resolution.status === "not-found") {
      return ServerResponse.badRequest(
        `Field path "${field_path}" was not found in ${documentWords(document)}`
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
      document,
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

    reportRunOutcome(req.payload.logger, { document, targetLocale: target_lng }, translated);

    const result: FieldTranslationResult = {
      status: "translated",
      value: translated.translatedData[resolution.fieldName],
    };
    return ServerResponse.success(result);
  }
}
