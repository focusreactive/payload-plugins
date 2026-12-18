import { randomUUID } from "node:crypto";

import { type PlainObject, isPlainObject } from "../../shared/plainObject";
import {
  type VeEditedField,
  type VeRowOperation,
  type VeRowOperationAnswer,
  type VeRowOptions,
  type VeRowsField,
  VE_ROW_OPERATION_PATH,
} from "../../shared/protocol";
import {
  type RowWrite,
  type RowWriteResult,
  type StoredRow,
  applyRowOperation,
  rowWriteOf,
} from "../../shared/rowWrite";
import {
  type DraftField,
  type SignedInRequest,
  DOCUMENT_NOT_UPDATABLE,
  draftFieldEndpoint,
  FIELD_CHANGED_SINCE_SHOWN,
  FIELD_NOT_EDITABLE,
} from "../fieldEdit/draftField";
import type { BlockTemplates } from "../rowTemplates/blockTemplates";
import type { Timings } from "../serverTiming";
import type { DraftRead } from "../storedDocument";
import {
  type RemovedRowOfAField,
  openRemovedRow,
  RESTORE_TOKEN_TTL_MS,
  sealRemovedRow,
} from "./restoreToken";
import { type StoredRows, storedRowsAt, topLevelValueWith } from "./storedRows";

import { holdsALocalizedField } from "../../shared/localizedFields";
import { newRowId } from "../../shared/rowId";
import {
  readRowOperation,
  readRowsField,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  rowsFieldAddressOf,
} from "../../shared/rowOperation";
import { declaredBlocksOf, listOf, namedFieldIn, slugOfBlock } from "../../shared/rowsFieldSchema";
import { templatesFor } from "../rowTemplates/blockTemplatesEndpoint";
import { withExplicitValues } from "./explicitRowValues";
import { optionsOf } from "./rowOptions";
import { rowsOfTheUser } from "./rowsOfTheUser";
import {
  forgetRestoreTokensOverAt,
  isUsedRestoreToken,
  markRestoreTokenUnused,
  markRestoreTokenUsed,
} from "./usedRestoreTokens";

export type RowEndpointOptions = {
  blockTemplates: BlockTemplates | undefined;
  rowVisibilityField: string | undefined;
};

type AskedRowOperation = VeEditedField & {
  rowsField: VeRowsField;
  operation: VeRowOperation;
  base: string[];
  operationId?: string;
};

type RowsAnswer = VeRowOperationAnswer & {
  rowIds?: string[];
  autosave?: boolean;
  options?: VeRowOptions;
};

type Written = Extract<RowWriteResult, { rows: unknown }>;

type RowsOfLocales = Record<string, StoredRow>;

const NOT_WRITTEN = { refusal: ROWS_NOT_EDITABLE } as const;

const OPERATION_ID_LIMIT = 64;

export const OPERATION_REMEMBERED_MS = 5 * 60 * 1000;

const isListOfStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const operationIdIn = ({ operationId }: PlainObject): string | undefined =>
  typeof operationId === "string" && operationId !== "" && operationId.length <= OPERATION_ID_LIMIT
    ? operationId
    : undefined;

const readAsked = (body: unknown): AskedRowOperation | null => {
  const rowsField = readRowsField(body);
  const operation = isPlainObject(body) ? readRowOperation(body.operation) : null;
  if (!rowsField || !operation || !isPlainObject(body) || !isListOfStrings(body.base)) return null;
  const operationId = operationIdIn(body);
  return {
    ...rowsField,
    base: body.base,
    key: rowsField.key ?? rowsField.path,
    operation,
    rowsField,
    ...(operationId !== undefined && { operationId }),
  };
};

export const referencedBlocksOf = ({ payload }: SignedInRequest): Record<string, unknown> =>
  Object.fromEntries((payload.config.blocks ?? []).map((block) => [block.slug, block]));

const userOf = ({ user }: SignedInRequest): string => `${user.collection}:${String(user.id)}`;

const placeOfTheField = (
  { key, locale, path, ...document }: VeRowsField,
  req: SignedInRequest
): string =>
  JSON.stringify([
    rowsFieldAddressOf({ ...document, path }),
    key ?? null,
    locale ?? null,
    userOf(req),
  ]);

const idsOf = (rows: readonly PlainObject[]): string[] => rows.map(({ id }) => String(id));

const isSameList = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((id, index) => id === other[index]);

const writeOf = async (
  req: SignedInRequest,
  { operation, rowsField }: AskedRowOperation,
  { blockTemplates }: RowEndpointOptions,
  removed: RemovedRowOfAField | null
): Promise<RowWrite | typeof NOT_WRITTEN | { refusal: typeof ROWS_CHANGED }> => {
  if (operation.type === "restore") {
    return removed
      ? { after: removed.after, row: removed.row, type: "restore" }
      : { refusal: ROWS_CHANGED };
  }
  if (operation.type !== "add" || operation.templateId === undefined) return rowWriteOf(operation);
  const { templateId } = operation;
  const templates = await templatesFor(req, rowsField, blockTemplates, templateId);
  const template = templates.find(({ id }) => id === templateId);
  if (!template || template.blockType !== operation.blockType) return NOT_WRITTEN;
  return rowWriteOf(operation, template.data);
};

const fieldsOfARow = (
  { config }: StoredRows,
  row: StoredRow,
  referencedBlocks: Record<string, unknown>
): readonly unknown[] => {
  if (config.type === "array") return listOf(config.fields);
  const block = declaredBlocksOf(config, referencedBlocks).find(
    (declared) => slugOfBlock(declared) === row.blockType
  );
  return listOf(block?.fields);
};

type RowsOfADocument = {
  field: DraftField;
  asked: AskedRowOperation;
  req: SignedInRequest;
  find(stored: unknown): StoredRows | null;
};

const readIn = ({ req }: RowsOfADocument, locale: string | undefined): DraftRead => ({
  depth: 0,
  locale,
  user: req.user,
});

const valueToSave = (
  { field, req }: RowsOfADocument,
  stored: unknown,
  held: StoredRows,
  rows: readonly StoredRow[]
): unknown =>
  withExplicitValues(
    topLevelValueWith(stored, held, rows),
    namedFieldIn(field.document.schemaFields(), held.topLevelName),
    referencedBlocksOf(req)
  );

const otherLocalesOf = ({ asked, req }: RowsOfADocument): string[] => {
  const { localization } = req.payload.config;
  return localization ? localization.localeCodes.filter((code) => code !== asked.locale) : [];
};

const rowInOtherLocales = async (
  rows: RowsOfADocument,
  { config }: StoredRows,
  rowId: string
): Promise<RowsOfLocales | undefined> => {
  const isTheSameInEveryLocale =
    config.localized === true || !holdsALocalizedField([config], referencedBlocksOf(rows.req));
  if (isTheSameInEveryLocale) return undefined;
  const held: RowsOfLocales = {};
  for (const locale of otherLocalesOf(rows)) {
    const stored = await rows.field.document.readAsStored(readIn(rows, locale));
    const row = rows.find(stored)?.rows.find(({ id }) => String(id) === rowId);
    if (row) held[locale] = row;
  }
  return Object.keys(held).length > 0 ? held : undefined;
};

const restoreInOtherLocales = async (
  rows: RowsOfADocument,
  rowId: string,
  inOtherLocales: RowsOfLocales
): Promise<boolean> => {
  const { document } = rows.field;
  let isRestoredEverywhere = true;
  for (const locale of otherLocalesOf(rows)) {
    const row = inOtherLocales[locale];
    try {
      const stored = row && (await document.readAsStored(readIn(rows, locale)));
      const held = row && rows.find(stored);
      if (!row || !held?.rows.some(({ id }) => String(id) === rowId)) continue;
      const restored = held.rows.map((kept) => (String(kept.id) === rowId ? row : kept));
      await document.saveDraftAsStored({
        autosave: rows.field.autosave,
        data: { [held.topLevelName]: valueToSave(rows, stored, held, restored) },
        key: rows.asked.key,
        locale,
        user: rows.req.user,
      });
    } catch {
      isRestoredEverywhere = false;
    }
  }
  return isRestoredEverywhere;
};

const isWritten = (
  saved: StoredRows,
  written: Written,
  write: RowWrite,
  base: readonly string[]
): boolean => {
  const savedIds = idsOf(saved.rows);
  if (write.type !== "setVisibility") {
    return isSameList(savedIds, idsOf(written.rows)) || !isSameList(savedIds, base);
  }
  const { visibilityField } = saved.field;
  const row = saved.rows.find(({ id }) => String(id) === write.rowId);
  return visibilityField !== null && Boolean(row?.[visibilityField]) === write.hidden;
};

const answerOf = async (
  { field, asked, req }: Omit<RowsOfADocument, "find">,
  options: RowEndpointOptions,
  timings: Timings
) => {
  if (field.shown === null) return DOCUMENT_NOT_UPDATABLE;
  const referencedBlocks = referencedBlocksOf(req);
  const find = (stored: unknown) =>
    storedRowsAt(field.document.schemaFields(), stored, asked.rowsField, {
      referencedBlocks,
      visibilityField: options.rowVisibilityField ?? null,
    });
  const rows: RowsOfADocument = { asked, field, find, req };
  const [stored, mayUpdate] = await Promise.all([
    timings.measure("stored", () => field.readStored()),
    timings.measure("access", () => field.document.mayUpdate(req)),
  ]);
  const found = find(stored);
  if (!found || found.readOnly) return FIELD_NOT_EDITABLE;
  if (!mayUpdate) return DOCUMENT_NOT_UPDATABLE;
  const held = await timings.measure("rows", () => rowsOfTheUser(found, { data: stored, req }));
  if (!held.mayUpdateTheField) return FIELD_NOT_EDITABLE;
  if (!isSameList(asked.base, idsOf(held.rows))) return FIELD_CHANGED_SINCE_SHOWN;

  const place = placeOfTheField(asked.rowsField, req);
  const { operation } = asked;
  const opened =
    operation.type === "restore"
      ? openRemovedRow(operation.token, place, req.payload.secret)
      : null;
  const restored = opened && !(await isUsedRestoreToken(req.payload, opened)) ? opened : null;
  const write = await writeOf(req, asked, options, restored);
  const written =
    "refusal" in write
      ? write
      : applyRowOperation(held.rows, held.field, write, {
          fieldsOf: (row) => fieldsOfARow(held, row, referencedBlocks),
          newId: newRowId,
          referencedBlocks,
        });
  if ("refusal" in written) {
    if (written.refusal === ROWS_CHANGED) return FIELD_CHANGED_SINCE_SHOWN;
    if (written.refusal === ROWS_NOT_EDITABLE) return FIELD_NOT_EDITABLE;
    const refusedByALimit: RowsAnswer = { ok: false, refusal: written.refusal };
    return refusedByALimit;
  }
  const { newRowId: addedRowId, removed } = written;
  const inOtherLocales = removed && (await rowInOtherLocales(rows, held, String(removed.row.id)));
  const restoreToken =
    removed &&
    sealRemovedRow(
      {
        ...removed,
        expiresAt: Date.now() + RESTORE_TOKEN_TTL_MS,
        tokenId: randomUUID(),
        ...(inOtherLocales && { inOtherLocales }),
      },
      place,
      req.payload.secret
    );
  if (removed && !restoreToken) return FIELD_NOT_EDITABLE;

  const isWrittenIn = (saved: StoredRows | null): saved is StoredRows =>
    saved !== null && "type" in write && isWritten(saved, written, write, asked.base);
  const rowsAfterSave = async (): Promise<StoredRows | null> => {
    const answeredBySave = find(
      await timings.measure("save", () =>
        (restored ? field.saveAsStored : field.save)({
          [held.topLevelName]: valueToSave(rows, stored, held, written.rows),
        })
      )
    );
    return isWrittenIn(answeredBySave)
      ? answeredBySave
      : find(await timings.measure("saved", () => field.readStored()));
  };
  if (restored) await markRestoreTokenUsed(req.payload, restored);
  const isWrittenDespiteTheFailure = async (): Promise<boolean> => {
    try {
      return isWrittenIn(find(await field.readStored()));
    } catch {
      return true;
    }
  };
  const saved = await rowsAfterSave().catch(async (error: unknown) => {
    if (restored && !(await isWrittenDespiteTheFailure())) {
      await markRestoreTokenUnused(req.payload, restored);
    }
    throw error;
  });
  if (!isWrittenIn(saved)) {
    if (restored) await markRestoreTokenUnused(req.payload, restored);
    return FIELD_NOT_EDITABLE;
  }
  if (restored) void forgetRestoreTokensOverAt(req.payload, Date.now());
  const isRestoredInOneLocaleOnly =
    restored?.inOtherLocales !== undefined &&
    !(await restoreInOtherLocales(rows, String(restored.row.id), restored.inOtherLocales));
  const savedIds = idsOf(saved.rows);
  const answer: RowsAnswer = {
    autosave: field.autosave,
    ok: true,
    options: optionsOf({ ...held, rows: saved.rows }, true, req),
    rowIds: savedIds,
    ...(addedRowId !== undefined && savedIds.includes(addedRowId) && { newRowId: addedRowId }),
    ...(restoreToken && { restoreToken }),
    ...(isRestoredInOneLocaleOnly && { inOneLocaleOnly: true }),
  };
  return answer;
};

type Remembered = { answer: object; at: number };

const answersOfOperations = new Map<string, Remembered>();

const forgetOldAnswers = (now: number) => {
  for (const [operation, { at }] of answersOfOperations) {
    if (now - at > OPERATION_REMEMBERED_MS) answersOfOperations.delete(operation);
  }
};

const answeredOnce = async <Answer extends object>(
  asked: AskedRowOperation,
  req: SignedInRequest,
  answer: () => Promise<Answer>
): Promise<Answer> => {
  if (asked.operationId === undefined) return answer();
  const now = Date.now();
  forgetOldAnswers(now);
  const operation = JSON.stringify([placeOfTheField(asked.rowsField, req), asked.operationId]);
  const remembered = answersOfOperations.get(operation);
  if (remembered) return remembered.answer as Answer;
  const answered = await answer();
  if ("ok" in answered && answered.ok === true) {
    answersOfOperations.set(operation, { answer: answered, at: now });
  }
  return answered;
};

export const rowOperationEndpoint = (options: RowEndpointOptions) =>
  draftFieldEndpoint({
    answer: (field, asked: AskedRowOperation, req, timings) =>
      answeredOnce(asked, req, () => answerOf({ asked, field, req }, options, timings)),
    inTurnPerDocument: true,
    path: VE_ROW_OPERATION_PATH,
    readAsked,
    refusedAnswer: { ok: false },
  });
