import type { PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import { authCollectionsOf, identityOf, requesterOf } from "../../shared/payload/identityOf.js";
import type { TaskInput, TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { addressOfRun, type RunRecordStoreFactory } from "../../modules/runs/index.js";
import type {
  DocumentAddress,
  GlobalAddress,
} from "../../../core/domain/document-address/index.js";
import { admitWork } from "../../../core/domain/runs/index.js";
import type { ListAnswers } from "../../../core/domain/row-pairing/index.js";
import { routeAddress, tooManyDocuments } from "../_lib/index.js";
import { GlobalAddressSchema } from "../../shared/validation/index.js";
import { authorisedByTheReadFilter, authorisedWork } from "../../shared/access/authorised.js";

import {
  EnqueueDocumentInputSchema,
  EnqueueGlobalInputSchema,
  EnqueueListInputSchema,
  wholeDocumentOnly,
  type EnqueueAsk,
  type EnqueueConfig,
} from "./model.js";
import { runLocales } from "./runLocales.js";
import { scopesByLocale } from "./scopesByLocale.js";
import { localesHoldingNothing } from "./localesHoldingNothing.js";
import type { ScopesAsked } from "./ScopesByLocale.types.js";
import { answerOf } from "./answerOf.js";
import { leaveUpToDate } from "./leaveUpToDate.js";
import { documentsAsked, documentsNamedBy, liveRunsOf, logSlugOf, refusalOf } from "./subject.js";
import type { Subject, WhichDocuments } from "./Subject.types.js";

type AskedOfOneDocument = { answers: ListAnswers; perLocale: ScopesAsked["perLocale"] };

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

    const { collection_id, collection_slug, unlinked_list_answers, locale_scopes, ...ask } =
      parsed.data;
    return await this.enqueue(
      req,
      ask,
      { kind: "collection", slug: collection_slug, which: { kind: "named", ids: collection_id } },
      { answers: unlinked_list_answers, perLocale: locale_scopes }
    );
  }

  async handleGlobal(req: PayloadRequest): Promise<Response> {
    const address = routeAddress<GlobalAddress>(req, GlobalAddressSchema);
    if (!address.parsed) return address.refusal;

    const parsed = EnqueueGlobalInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { unlinked_list_answers, locale_scopes, ...ask } = parsed.data;
    return await this.enqueue(
      req,
      ask,
      { kind: "global", address: address.address },
      { answers: unlinked_list_answers, perLocale: locale_scopes }
    );
  }

  async handleList(req: PayloadRequest): Promise<Response> {
    const parsed = EnqueueListInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_id, collection_slug, select_all, ...ask } = parsed.data;
    const which: WhichDocuments = select_all
      ? { kind: "every" }
      : { kind: "named", ids: collection_id };
    return await this.enqueue(
      req,
      ask,
      { kind: "collection", slug: collection_slug, which },
      { answers: {}, perLocale: undefined }
    );
  }

  private async enqueue(
    req: PayloadRequest,
    ask: EnqueueAsk,
    subject: Subject,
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

    const unavailable = refusalOf(subject, this.config, req.payload);
    if (unavailable) return unavailable;

    const locales = runLocales(req, logSlugOf(subject), ask.target_lng);
    if (!locales.resolved) return locales.refusal;
    const { sourceLng, targets } = locales;
    const scopes = scopesByLocale({ targets, shared, perLocale });

    const workFor = (documents: readonly DocumentAddress[]): TaskInput[] => {
      return documents.flatMap((document) =>
        [...scopes].map(([targetLng, scope]) => ({
          document,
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

    const everyDocument = subject.kind === "collection" && subject.which.kind === "every";
    const allowed = this.config.maxDocumentsPerRequest;
    const named = await documentsNamedBy(req, subject, allowed);
    if (named.total > allowed) {
      return ServerResponse.badRequest(tooManyDocuments(named.total, allowed));
    }

    const runs = this.runRecordStoreFactory(req.payload);
    const { authorised, refused } = everyDocument
      ? { authorised: authorisedByTheReadFilter(workFor(named.documents), requester), refused: [] }
      : await authorisedWork({
          payload: req.payload,
          user: req.user,
          requester,
          tasks: workFor(named.documents),
        });

    const unwritten = await localesHoldingNothing({
      payload: req.payload,
      documents: documentsAsked(subject, authorised),
      scopes,
      config: this.config,
    });
    if (unwritten.length > 0) return ServerResponse.badRequest(wholeDocumentOnly(unwritten));

    const { behind, upToDate } = this.config.stalenessFactory
      ? await leaveUpToDate(
          authorised,
          this.config.stalenessFactory(req.payload),
          req.user,
          req.payload.logger
        )
      : { behind: authorised, upToDate: [] };

    const inFlight = await liveRunsOf(runs, subject, behind);
    const { admitted, busyDocuments } = admitWork({
      work: behind,
      inFlight: inFlight.map((row) => ({ document: addressOfRun(row) })),
    });

    const runner = this.taskRunnerFactory.create(req.payload);
    const assigned = await runner.enqueue(admitted);

    return answerOf(subject, {
      queued: admitted.length,
      refused,
      busy: busyDocuments,
      upToDate,
      assigned,
    });
  }
}
