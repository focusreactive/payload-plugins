import type { PayloadRequest } from "payload";

import {
  type CollectionAddress,
  type DocumentAddress,
  type GlobalAddress,
  storedKeyOf,
} from "../../../core/domain/document-address/index.js";
import type { ProvenanceReceipt } from "../../../core/domain/provenance/index.js";
import type {
  DocumentTranslationState,
  LocaleRows,
} from "../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";
import {
  documentRunStateOf,
  newestRun,
  reportedRuns,
  runStateOf,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import { ServerResponse } from "../../shared/index.js";
import { fetchDocumentLocale } from "../../shared/payload/documentLocale.js";
import { NO_LOCALIZATION } from "../../shared/http/readRefusals.js";
import { registeredConfigOf } from "../../shared/payload/registeredConfigOf.js";
import {
  localeRowsOf,
  readLocales,
  readState,
  refusalOfUnavailable,
  requireReadableDocument,
  routeAddress,
  type ReadableDocument,
  type ReadLocales,
} from "../_lib/index.js";

import { collectionPresentation } from "./collectionPresentation.js";
import { documentTree } from "./documentTree.js";
import { excludedLabels } from "./excludedLabels.js";
import { localeContentOf } from "./localeContent.js";
import { CollectionAddressSchema, GlobalAddressSchema } from "../../shared/validation/index.js";

import type { GetDocumentStateConfig } from "./model.js";

type DocumentRead = {
  req: PayloadRequest;
  readable: ReadableDocument;
  locales: ReadLocales;
};

const receiptsByLocale = (
  receipts: readonly ProvenanceReceipt[]
): ReadonlyMap<LocaleCode, ProvenanceReceipt> => {
  return new Map(receipts.map((receipt) => [receipt.targetLocale, receipt]));
};

const NOTHING_ASKED: LocaleRows = { unlinkedLists: [], missingRows: [] };

export class GetDocumentStateHandler {
  private readonly config: GetDocumentStateConfig;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(config: GetDocumentStateConfig, runRecordStoreFactory: RunRecordStoreFactory) {
    this.config = config;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress<CollectionAddress>(req, CollectionAddressSchema);
    if (!parsed.parsed) return parsed.refusal;
    return await this.answer(req, parsed.address);
  }

  async handleGlobal(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress<GlobalAddress>(req, GlobalAddressSchema);
    if (!parsed.parsed) return parsed.refusal;
    return await this.answer(req, parsed.address);
  }

  private async answer(req: PayloadRequest, address: DocumentAddress): Promise<Response> {
    const unavailable = refusalOfUnavailable(address, this.config.managed, req.payload);
    if (unavailable) return unavailable;

    const locales = readLocales(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    const found = await requireReadableDocument({
      req,
      document: address,
      sourceLocale: locales.source,
    });
    if (!found.readable) return found.refusal;

    return ServerResponse.success(await this.stateOf({ req, readable: found.document, locales }));
  }

  private shapeOf({
    req,
    readable,
  }: Pick<DocumentRead, "req" | "readable">): Pick<DocumentTranslationState, "tree" | "excluded"> {
    const { address, content: document } = readable;
    const schema = this.config.schemaMap.get(storedKeyOf(address).slug) ?? [];
    const registered =
      address.kind === "collection"
        ? req.payload.config.collections.find((one) => one.slug === address.collection)
        : registeredConfigOf(req.payload, address);
    const presentation = collectionPresentation({
      fields: registered?.fields ?? [],
      sharedBlocks: req.payload.config.blocks ?? [],
      language: req.i18n?.language,
    });
    return {
      tree: documentTree({ document, schema, presentation }),
      excluded: excludedLabels(schema, presentation),
    };
  }

  private async rowsAsTheyStand(read: DocumentRead, locale: LocaleCode): Promise<LocaleRows> {
    const { req, readable } = read;
    const target = await fetchDocumentLocale({
      payload: req.payload,
      document: readable.address,
      locale,
      user: req.user,
    });
    if (!target) return NOTHING_ASKED;
    const schema = this.config.schemaMap.get(storedKeyOf(readable.address).slug) ?? [];
    return localeRowsOf({ schema, source: readable.content, target });
  }

  private async stateOf(read: DocumentRead): Promise<DocumentTranslationState> {
    const { req, readable, locales } = read;
    const { address, content: document } = readable;
    const { id } = storedKeyOf(address);
    const [shown, everyRun] = await Promise.all([
      readState({
        payload: req.payload,
        documents:
          address.kind === "collection"
            ? { kind: "collection", collection: address.collection, grantedIds: [id] }
            : address,
        targets: locales.targets,
        holdsText: this.config.holdsText,
        provenance: this.config.provenance,
        runRecordStoreFactory: this.runRecordStoreFactory,
        failedWindowMs: this.config.failedWindowMs,
      }),
      this.runRecordStoreFactory(req.payload).findByDocument(storedKeyOf(address)),
    ]);
    const holdsContent = (locale: LocaleCode) => {
      return shown.holding.get(locale)?.has(id) === true;
    };
    const receipts = receiptsByLocale(shown.receipts.get(id) ?? []);
    const receiptIfHeld = (locale: LocaleCode) => {
      return holdsContent(locale) ? receipts.get(locale) : undefined;
    };
    const original = this.config.fingerprintOf(address, document) ?? {};

    return {
      ...(address.kind === "collection"
        ? { collection: address.collection, id: address.id }
        : { global: address.global }),
      sourceLocale: locales.source,
      ...this.shapeOf(read),
      locales: await Promise.all(
        locales.targets.map(async (locale) => ({
          locale,
          rows: await this.rowsAsTheyStand(read, locale),
          content: localeContentOf({
            holdsContent: holdsContent(locale),
            keepsRecords: this.config.provenance !== undefined,
            receipt: receiptIfHeld(locale),
            original,
          }),
          run: runStateOf({ runs: shown.runs, locale, configuredLocales: locales.configured }),
        }))
      ),
      run: documentRunStateOf({
        newestRun: reportedRuns(newestRun(everyRun)),
        runsInWindow: shown.runs,
        configuredLocales: locales.configured,
      }),
    };
  }
}
