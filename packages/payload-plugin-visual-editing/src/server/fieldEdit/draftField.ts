import type { Endpoint, Payload, PayloadRequest, SelectType } from "payload";

import { headersWithCors } from "payload";

import type { EditableSchema } from "../../shared/editableSchema/editableSchema.js";
import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { VeEditedField } from "../../shared/protocol.js";
import type { StoredDocument } from "../storedDocument.js";

import {
  CHANGED_ELSEWHERE,
  NOT_EDITABLE,
  REQUEST_UNREADABLE,
  SAVE_FAILED,
} from "../../shared/fieldEdit.js";
import { topLevelNameOf } from "../../shared/fieldKey.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { jsonBodyOf } from "../endpointJson.js";
import { isFromTheOriginOfTheServer } from "../requestOrigin.js";
import { isLocaleOf } from "../localeCodesKeyingValues.js";
import { schemaCacheOf } from "../schemaCache.js";
import { storedDocumentOf } from "../storedDocument.js";
import { holdsRowAt } from "./editedField.js";

export type SignedInRequest = PayloadRequest & { user: NonNullable<PayloadRequest["user"]> };

export type DraftField = {
  autosave: boolean;
  document: StoredDocument;
  schema: EditableSchema;
  shown: unknown;
  readStored(): Promise<unknown>;
  heldRowBefore(rowKey: string): Promise<boolean>;
  save(data: Record<string, unknown>): Promise<unknown>;
};

type Refusal = { reason: SaveRefusal; status: number };

type DraftFieldEndpoint<Asked extends VeEditedField, Answer extends object> = {
  path: string;
  readAsked(body: unknown): Asked | null;
  answer(field: DraftField, asked: Asked, req: SignedInRequest): Promise<Answer | Refusal>;
  refusedAnswer: object;
  inTurnPerDocument?: boolean;
};

const ANSWERED = 200;
const UNREADABLE = 400;
const SIGNED_OUT = 401;
const FORBIDDEN = 403;
const UNKNOWN = 404;
const WITHOUT_DRAFTS = 409;
const CHANGED_SINCE_SHOWN = 412;
const NOT_EDITABLE_FIELD = 422;
const LOCKED = 423;
const FAILED = 500;

const REASON_OF_STATUS: ReadonlyMap<number, SaveRefusal> = new Map([
  [SIGNED_OUT, "signed-out"],
  [FORBIDDEN, NOT_EDITABLE],
  [UNKNOWN, NOT_EDITABLE],
  [WITHOUT_DRAFTS, "no-drafts"],
  [CHANGED_SINCE_SHOWN, CHANGED_ELSEWHERE],
  [NOT_EDITABLE_FIELD, NOT_EDITABLE],
  [LOCKED, "locked"],
]);

const refusalOfStatus = (status: number): Refusal => ({
  reason: REASON_OF_STATUS.get(status) ?? SAVE_FAILED,
  status,
});

export const FIELD_NOT_EDITABLE = refusalOfStatus(NOT_EDITABLE_FIELD);

export const FIELD_CHANGED_SINCE_SHOWN = refusalOfStatus(CHANGED_SINCE_SHOWN);

export const DOCUMENT_NOT_UPDATABLE = refusalOfStatus(FORBIDDEN);

const NOT_SIGNED_IN = refusalOfStatus(SIGNED_OUT);

const FROM_ANOTHER_ORIGIN = refusalOfStatus(FORBIDDEN);

export const BODY_UNREADABLE: Refusal = { reason: REQUEST_UNREADABLE, status: UNREADABLE };

const LOCALE_UNKNOWN = refusalOfStatus(UNREADABLE);

const DOCUMENT_UNKNOWN = refusalOfStatus(UNKNOWN);

const DOCUMENT_WITHOUT_DRAFTS = refusalOfStatus(WITHOUT_DRAFTS);

const refusalOfFailure = (error: unknown): Refusal => {
  const status = error instanceof Error && "status" in error ? error.status : undefined;
  return refusalOfStatus(typeof status === "number" ? status : FAILED);
};

const isRefusal = (answered: object): answered is Refusal => "reason" in answered;

const namesLocaleOf = (payload: Payload, locale: string | undefined): boolean =>
  isLocaleOf(payload, locale) && (locale !== undefined || !payload.config.localization);

const inLocaleOfProject = <Asked extends VeEditedField>(payload: Payload, asked: Asked): Asked =>
  payload.config.localization ? asked : { ...asked, locale: undefined };

const selectOf = (key: string): SelectType => ({
  [topLevelNameOf(key)]: true,
});

const draftFieldOf = async (
  req: SignedInRequest,
  asked: VeEditedField
): Promise<DraftField | Refusal> => {
  const { payload, user } = req;
  if (!namesLocaleOf(payload, asked.locale)) return LOCALE_UNKNOWN;

  const document = storedDocumentOf(payload, asked);
  if (!document) return DOCUMENT_UNKNOWN;

  const drafts = document.drafts();
  if (!drafts) return DOCUMENT_WITHOUT_DRAFTS;

  const schema = schemaCacheOf(payload)?.get(asked.collectionSlug, payload);
  if (!schema) return FIELD_NOT_EDITABLE;

  const { key, locale } = asked;
  const read = { depth: 0, locale, select: selectOf(key), user };
  const shown = await document.readAsTheEditor(read);
  const { autosave } = drafts;
  return {
    autosave,
    document,
    heldRowBefore: (rowKey) =>
      document.anyLatestVersionHolds(locale, topLevelNameOf(rowKey), (version) =>
        holdsRowAt(version, rowKey)
      ),
    readStored: () => document.readAsStored(read),
    save: (data) => document.saveDraft({ autosave, data, locale, user }),
    schema,
    shown,
  };
};

const answersOfDocuments = new Map<string, Promise<void>>();

const afterEarlierAnswersOf = async <Answered>(
  asked: VeEditedField,
  answer: () => Promise<Answered>
): Promise<Answered> => {
  const address = documentAddressOf(asked);
  const earlierAnswers = answersOfDocuments.get(address);
  let endTheAnswer: (() => void) | undefined;
  const ended = new Promise<void>((resolve) => {
    endTheAnswer = resolve;
  });
  answersOfDocuments.set(address, ended);
  try {
    await earlierAnswers;
    return await answer();
  } finally {
    endTheAnswer?.();
    if (answersOfDocuments.get(address) === ended) answersOfDocuments.delete(address);
  }
};

const isSignedIn = (req: PayloadRequest): req is SignedInRequest => Boolean(req.user);

const NOT_CACHED = { "Cache-Control": "no-store" };

const respond = (body: object, status: number, req: PayloadRequest): Response =>
  Response.json(body, {
    headers: headersWithCors({ headers: new Headers(NOT_CACHED), req }),
    status,
  });

const respondToTheAdminAlone = (body: object, status: number): Response =>
  Response.json(body, { headers: new Headers({ ...NOT_CACHED, Vary: "Origin" }), status });

type SignedInEndpoint<Asked, Answer extends object> = {
  path: string;
  readAsked(body: unknown): Asked | null;
  answer(req: SignedInRequest, asked: Asked): Promise<Answer | Refusal>;
  refusedAnswer: object;
  fromTheAdminAlone?: boolean;
};

export const signedInEndpoint = <Asked, Answer extends object>({
  answer,
  fromTheAdminAlone = false,
  path,
  readAsked,
  refusedAnswer,
}: SignedInEndpoint<Asked, Answer>): Endpoint => {
  const tell = (body: object, status: number, req: PayloadRequest): Response =>
    fromTheAdminAlone ? respondToTheAdminAlone(body, status) : respond(body, status, req);

  const refuse = ({ reason, status }: Refusal, req: PayloadRequest): Response =>
    tell({ ...refusedAnswer, reason }, status, req);

  return {
    handler: async (req) => {
      if (fromTheAdminAlone && !isFromTheOriginOfTheServer(req)) {
        return refuse(FROM_ANOTHER_ORIGIN, req);
      }
      if (!isSignedIn(req)) return refuse(NOT_SIGNED_IN, req);

      const asked = readAsked(await jsonBodyOf(req));
      if (!asked) return refuse(BODY_UNREADABLE, req);

      try {
        const answered = await answer(req, asked);
        return isRefusal(answered) ? refuse(answered, req) : tell(answered, ANSWERED, req);
      } catch (error) {
        return refuse(refusalOfFailure(error), req);
      }
    },
    method: "post",
    path,
  };
};

export const draftFieldEndpoint = <Asked extends VeEditedField, Answer extends object>({
  answer,
  inTurnPerDocument = false,
  path,
  readAsked,
  refusedAnswer,
}: DraftFieldEndpoint<Asked, Answer>): Endpoint => {
  const answerAbout = async (req: SignedInRequest, asked: Asked): Promise<Answer | Refusal> => {
    const field = await draftFieldOf(req, asked);
    return isRefusal(field) ? field : answer(field, asked, req);
  };

  return signedInEndpoint({
    answer: (req, posted: Asked) => {
      const asked = inLocaleOfProject(req.payload, posted);
      return inTurnPerDocument
        ? afterEarlierAnswersOf(asked, () => answerAbout(req, asked))
        : answerAbout(req, asked);
    },
    path,
    readAsked,
    refusedAnswer,
  });
};
