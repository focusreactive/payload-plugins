import type { PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import { authCollectionsOf, identityOf, requesterOf } from "../../shared/payload/identityOf.js";
import type { TaskInput, TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { addressOfRun, type RunRecordStoreFactory } from "../../modules/runs/index.js";
import {
  collectionAddressOf,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";
import { admitWork } from "../../../core/domain/runs/index.js";
import type { ListAnswers } from "../../../core/domain/row-pairing/index.js";
import { isCollectionAvailable, tooManyDocuments } from "../_lib/index.js";
import { getAllCollectionIds } from "../../shared/payload/collections.js";
import {
  authorisedByTheReadFilter,
  authorisedWork,
  type AuthorisedWork,
} from "../../shared/access/authorised.js";

import {
  EnqueueDocumentInputSchema,
  EnqueueListInputSchema,
  toAssignmentOutputs,
  wholeDocumentOnly,
  type EnqueueAsk,
  type EnqueueConfig,
} from "./model.js";
import { runLocales } from "./runLocales.js";
import { scopesByLocale } from "./scopesByLocale.js";
import { localesHoldingNothing } from "./localesHoldingNothing.js";
import type { ScopesAsked } from "./ScopesByLocale.types.js";

type AskedOfOneDocument = { answers: ListAnswers; perLocale: ScopesAsked["perLocale"] };

const idOf = (document: DocumentAddress): string => {
  return collectionAddressOf(document).id;
};

const documentsIn = (work: readonly AuthorisedWork[]): string[] => {
  return [...new Set(work.map((item) => idOf(item.document)))];
};

type WhichDocuments = { kind: "named"; ids: readonly string[] } | { kind: "every" };

export class EnqueueTranslationHandler {
  private readonly config: EnqueueConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(
    config: EnqueueConfig,
    taskRunnerFactory: TaskRunnerFactory,
    runRecordStoreFactory: RunRecordStoreFactory
  ) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  async handleDocument(req: PayloadRequest): Promise<Response> {
    const parsed = EnqueueDocumentInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_id, unlinked_list_answers, locale_scopes, ...ask } = parsed.data;
    return await this.enqueue(
      req,
      ask,
      { kind: "named", ids: collection_id },
      { answers: unlinked_list_answers, perLocale: locale_scopes }
    );
  }

  async handleList(req: PayloadRequest): Promise<Response> {
    const parsed = EnqueueListInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_id, select_all, ...ask } = parsed.data;
    const which: WhichDocuments = select_all
      ? { kind: "every" }
      : { kind: "named", ids: collection_id };
    return await this.enqueue(req, ask, which, { answers: {}, perLocale: undefined });
  }

  private async enqueue(
    req: PayloadRequest,
    ask: EnqueueAsk,
    which: WhichDocuments,
    { answers, perLocale }: AskedOfOneDocument
  ): Promise<Response> {
    const { publish_on_translation: publishOnTranslation } = ask;
    const shared = {
      filters: ask.filters ?? [],
      lists: { rebuild: ask.rebuild, unlinkedLists: ask.unlinked_lists, answers },
    };

    if (publishOnTranslation && !(await this.config.mayPublish(req))) {
      return ServerResponse.forbidden();
    }

    const collectionSlug = isCollectionAvailable(
      ask.collection_slug,
      this.config.availableCollections
    );
    if (!collectionSlug) {
      return ServerResponse.badRequest(
        "Content of this collection is not available for translation"
      );
    }

    const locales = runLocales(req, collectionSlug, ask.target_lng);
    if (!locales.resolved) return locales.refusal;
    const { sourceLng, targets } = locales;
    const scopes = scopesByLocale({ targets, shared, perLocale });

    const workFor = (ids: readonly string[]): TaskInput[] => {
      return ids.flatMap((id) =>
        [...scopes].map(([targetLng, scope]) => ({
          document: { kind: "collection" as const, collection: collectionSlug, id },
          sourceLng,
          targetLng,
          publishOnTranslation,
          ...scope,
        }))
      );
    };

    const identity = identityOf(req, authCollectionsOf(req.payload), req.payload.logger);
    if (identity.kind === "unnameable") return ServerResponse.forbidden();
    const requester = requesterOf(identity);

    const everyDocument = which.kind === "every";
    const allowed = this.config.maxDocumentsPerRequest;
    const { ids, total } = everyDocument
      ? await getAllCollectionIds(req.payload, collectionSlug, req.user, allowed + 1)
      : { ids: which.ids, total: which.ids.length };

    if (total > allowed) return ServerResponse.badRequest(tooManyDocuments(total, allowed));

    const runs = this.runRecordStoreFactory(req.payload);
    const { authorised, refused } = everyDocument
      ? { authorised: authorisedByTheReadFilter(workFor(ids), requester), refused: [] }
      : await authorisedWork({
          payload: req.payload,
          user: req.user,
          requester,
          tasks: workFor(ids),
        });

    const unwritten = await localesHoldingNothing({
      payload: req.payload,
      collectionSlug,
      ids: documentsIn(authorised),
      scopes,
      config: this.config,
    });
    if (unwritten.length > 0) return ServerResponse.badRequest(wholeDocumentOnly(unwritten));

    const inFlight = everyDocument
      ? await runs.findLiveInCollection(collectionSlug)
      : await runs.findLiveForDocuments(collectionSlug, documentsIn(authorised));
    const { admitted, busyDocuments } = admitWork({
      work: authorised,
      inFlight: inFlight.map((row) => ({ document: addressOfRun(row) })),
    });
    const busy = busyDocuments.map(idOf);

    const runner = this.taskRunnerFactory.create(req.payload);
    const assigned = await runner.enqueue(admitted);

    return ServerResponse.success({
      success: true,
      queued: admitted.length,
      ...(refused.length > 0 ? { refused: refused.map(idOf) } : {}),
      ...(busy.length > 0 ? { busy } : {}),
      ...(assigned ? { assignments: toAssignmentOutputs(assigned) } : {}),
    });
  }
}
