import type { Payload, PayloadRequest } from "payload";

import type { EditableSchema } from "../../shared/editableSchema/editableSchema.js";
import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { VeEditedField } from "../../shared/protocol.js";
import type { RegisterEndpoint } from "../guarded.js";
import type { StoredDocument } from "../storedDocument.js";

import {
  CHANGED_ELSEWHERE,
  NOT_EDITABLE,
  REQUEST_UNREADABLE,
  SAVE_FAILED,
} from "../../shared/fieldEdit.js";
import { topLevelNameOf } from "../../shared/fieldKey.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { json } from "../endpointJson.js";
import { pathInPlugin } from "../guarded.js";
import { isFromTheOriginOfTheServer } from "../requestOrigin.js";
import { projectLocaleOf } from "../localeCodesKeyingValues.js";
import { schemaCacheOf } from "../schemaCache.js";
import { timingsOf } from "../serverTiming.js";
import type { Timings } from "../serverTiming.js";
import { storedDocumentOf } from "../storedDocument.js";
import { holdsRowAt } from "./editedField.js";

export type SignedInRequest = PayloadRequest & { user: NonNullable<PayloadRequest["user"]> };

export type DraftField = {
  autosave: boolean;
  document: StoredDocument;
  schema: EditableSchema;
  shown: unknown;
  readShown(): Promise<unknown>;
  readStored(): Promise<unknown>;
  heldRowBefore(rowKey: string): Promise<boolean>;
  save(data: Record<string, unknown>): Promise<unknown>;
  saveAsStored(data: Record<string, unknown>): Promise<unknown>;
};

export type Refusal = { reason: SaveRefusal; status: number };

export type Operation<Answer extends object> = RegisterEndpoint & {
  run(req: SignedInRequest, raw: unknown): Promise<Answer | Refusal>;
};

type DraftFieldEndpoint<Asked extends VeEditedField, Answer extends object> = {
  path: string;
  readAsked(body: unknown): Asked | null;
  answer(
    field: DraftField,
    asked: Asked,
    req: SignedInRequest,
    timings: Timings
  ): Promise<Answer | Refusal>;
  refusedAnswer: object;
  inTurnPerDocument?: boolean;
  maxBodyBytes?: number;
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
  projectLocaleOf(payload, locale) !== null &&
  (locale !== undefined || !payload.config.localization);

const inLocaleOfProject = <Asked extends VeEditedField>(payload: Payload, asked: Asked): Asked =>
  payload.config.localization ? asked : { ...asked, locale: undefined };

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
  const read = { depth: 0, locale, user };
  const shown = await document.readAsTheEditor(read);
  const { autosave } = drafts;
  return {
    autosave,
    document,
    heldRowBefore: (rowKey) =>
      document.anyLatestVersionHolds(user, locale, topLevelNameOf(rowKey), (version) =>
        holdsRowAt(version, rowKey)
      ),
    readShown: () => document.readAsTheEditor({ ...read, fallbackLocale: false }),
    readStored: () => document.readAsStored(read),
    save: (data) => document.saveDraft({ autosave, data, key, locale, user }),
    saveAsStored: (data) => document.saveDraftAsStored({ autosave, data, key, locale, user }),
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

type SignedInEndpoint<Asked, Answer extends object> = {
  path: string;
  readAsked(body: unknown): Asked | null;
  answer(req: SignedInRequest, asked: Asked, timings: Timings): Promise<Answer | Refusal>;
  refusedAnswer: object;
  maxBodyBytes?: number;
  fromTheAdminAlone?: boolean;
};

export const signedInEndpoint = <Asked, Answer extends object>({
  answer,
  fromTheAdminAlone = false,
  maxBodyBytes,
  path,
  readAsked,
  refusedAnswer,
}: SignedInEndpoint<Asked, Answer>): Operation<Answer> => {
  const refuse = ({ reason, status }: Refusal, timings: Timings): Response =>
    json({ ...refusedAnswer, reason }, status, timings);

  const run = async (
    req: SignedInRequest,
    raw: unknown,
    timings: Timings = timingsOf()
  ): Promise<Answer | Refusal> => {
    if (fromTheAdminAlone && !isFromTheOriginOfTheServer(req)) return FROM_ANOTHER_ORIGIN;
    const asked = readAsked(raw);
    if (!asked) return BODY_UNREADABLE;
    try {
      return await answer(req, asked, timings);
    } catch (error) {
      const refusal = refusalOfFailure(error);
      if (refusal.status === FAILED) {
        req.payload.logger.error({ err: error, msg: `[visual-editing] ${path} failed` });
      }
      return refusal;
    }
  };

  const register: RegisterEndpoint = (guard) =>
    guard.endpoint({
      capability: "editInline",
      handler: async ({ input, req }) => {
        const timings = timingsOf();
        const answered = await run(req as SignedInRequest, input, timings);
        return isRefusal(answered) ? refuse(answered, timings) : json(answered, ANSWERED, timings);
      },
      input: (raw: unknown) => raw,
      kind: "panel",
      maxBodyBytes,
      method: "post",
      path: pathInPlugin(path),
    });

  return Object.assign(register, { run });
};

export const draftFieldEndpoint = <Asked extends VeEditedField, Answer extends object>({
  answer,
  inTurnPerDocument = false,
  maxBodyBytes,
  path,
  readAsked,
  refusedAnswer,
}: DraftFieldEndpoint<Asked, Answer>): Operation<Answer> => {
  const answerAbout = async (
    req: SignedInRequest,
    asked: Asked,
    timings: Timings
  ): Promise<Answer | Refusal> => {
    const field = await timings.measure("read", () => draftFieldOf(req, asked));
    return isRefusal(field)
      ? field
      : timings.measure("answer", () => answer(field, asked, req, timings));
  };

  return signedInEndpoint({
    answer: (req, posted: Asked, timings) => {
      const asked = inLocaleOfProject(req.payload, posted);
      return inTurnPerDocument
        ? afterEarlierAnswersOf(asked, () => answerAbout(req, asked, timings))
        : answerAbout(req, asked, timings);
    },
    maxBodyBytes,
    path,
    readAsked,
    refusedAnswer,
  });
};
