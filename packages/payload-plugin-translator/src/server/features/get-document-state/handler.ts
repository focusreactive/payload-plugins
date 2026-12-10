import type { CollectionSlug, PayloadRequest } from "payload";

import type { ProvenanceReceipt } from "../../../core/domain/provenance/index.js";
import type { DocumentRunState } from "../../../types/wire/DocumentRunState.js";
import type {
  DocumentTranslationState,
  LocaleRows,
} from "../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";
import {
  assignmentsFromRows,
  documentRunStateOf,
  newestRun,
  reportedRuns,
  runStateOf,
  type RunRecord,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import { ServerResponse } from "../../shared/index.js";
import { authorisedHandles } from "../../shared/access/authorisedHandles.js";
import { authorisedToStart } from "../../shared/access/authorisedToStart.js";
import { fetchDocumentLocale } from "../../shared/payload/documentLocale.js";
import { NOT_MANAGED, NO_LOCALIZATION } from "../../shared/http/readRefusals.js";
import {
  isCollectionAvailable,
  localeRowsOf,
  readLocales,
  readState,
  requireReadableDocument,
  type ReadLocales,
} from "../_lib/index.js";

import { collectionPresentation } from "./collectionPresentation.js";
import { documentTree } from "./documentTree.js";
import { excludedLabels } from "./excludedLabels.js";
import { localeContentOf } from "./localeContent.js";
import { GetDocumentStateInputSchema, type GetDocumentStateConfig } from "./model.js";

type DocumentRead = {
  req: PayloadRequest;
  collection: CollectionSlug;
  id: string;
  document: Record<string, unknown>;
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
    const parsed = GetDocumentStateInputSchema.safeParse(req.routeParams);
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_slug, collection_id } = parsed.data;
    const collection = isCollectionAvailable(collection_slug, this.config.availableCollections);
    if (!collection) return ServerResponse.badRequest(NOT_MANAGED);

    const locales = readLocales(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    const found = await requireReadableDocument({
      req,
      collection,
      id: collection_id,
      sourceLocale: locales.source,
    });
    if (!found.readable) return found.refusal;

    return ServerResponse.success(
      await this.stateOf({ req, collection, id: collection_id, document: found.document, locales })
    );
  }

  private shapeOf({
    req,
    collection,
    document,
  }: Pick<DocumentRead, "req" | "collection" | "document">): Pick<
    DocumentTranslationState,
    "tree" | "excluded"
  > {
    const schema = this.config.schemaMap.get(collection) ?? [];
    const registered = req.payload.config.collections.find((one) => one.slug === collection);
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
    const { req, collection, id, document } = read;
    const target = await fetchDocumentLocale({
      payload: req.payload,
      collection,
      id,
      locale,
      user: req.user,
    });
    if (!target) return NOTHING_ASKED;
    const schema = this.config.schemaMap.get(collection) ?? [];
    return localeRowsOf({ schema, source: document, target });
  }

  private async stateOf(read: DocumentRead): Promise<DocumentTranslationState> {
    const { req, collection, id, document, locales } = read;
    const [shown, everyRun] = await Promise.all([
      readState({
        payload: req.payload,
        collection,
        ids: [id],
        targets: locales.targets,
        holdsText: this.config.holdsText,
        provenance: this.config.provenance,
        runRecordStoreFactory: this.runRecordStoreFactory,
        failedWindowMs: this.config.failedWindowMs,
      }),
      this.runRecordStoreFactory(req.payload).findByDocument({
        collectionSlug: collection,
        collectionId: id,
      }),
    ]);
    const holdsContent = (locale: LocaleCode) => {
      return shown.holding.get(locale)?.has(id) === true;
    };
    const receipts = receiptsByLocale(shown.receipts.get(id) ?? []);
    const receiptIfHeld = (locale: LocaleCode) => {
      return holdsContent(locale) ? receipts.get(locale) : undefined;
    };
    const original = this.config.fingerprintOf(collection, document) ?? {};
    const newest = newestRun(everyRun);
    const run = documentRunStateOf({
      newestRun: reportedRuns(newest),
      runsInWindow: shown.runs,
      configuredLocales: locales.configured,
    });

    return {
      collection,
      id,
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
      run: run && { ...run, may: await this.mayOn(read, newest) },
    };
  }

  private async mayOn(
    read: DocumentRead,
    newest: readonly RunRecord[]
  ): Promise<DocumentRunState["may"]> {
    const [run, cancel] = await Promise.all([
      this.mayStart(read.req, newest),
      this.mayCancel(read),
    ]);
    return { run, cancel };
  }

  private async mayStart(req: PayloadRequest, newest: readonly RunRecord[]): Promise<boolean> {
    const { authorised } = await authorisedToStart({
      req,
      mayManageJobs: this.config.mayManageJobs,
      runs: assignmentsFromRows(newest),
    });
    return authorised.length > 0;
  }

  private async mayCancel({ req, collection, id }: DocumentRead): Promise<boolean> {
    const live = await this.runRecordStoreFactory(req.payload).findLiveForDocuments(collection, [
      id,
    ]);
    if (live.length === 0) return false;
    const { refused } = await authorisedHandles({
      req,
      mayManageJobs: this.config.mayManageJobs,
      runs: assignmentsFromRows(live),
    });
    return refused.length === 0;
  }
}
