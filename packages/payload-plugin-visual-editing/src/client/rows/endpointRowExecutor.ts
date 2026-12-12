import type { EndpointCaller } from "../../shared/endpointCaller.js";
import {
  type VeBlockTemplateOption,
  type VeRowOperationAnswer,
  type VeRowOptions,
  type VeRowRefusal,
  type VeRowsField,
  VE_BLOCK_TEMPLATES_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../shared/protocol.js";
import type { RowExecutor } from "./rowExecutor.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { newRowId } from "../../shared/rowId.js";
import {
  readBlockTemplateOptions,
  readRowOperationAnswer,
  readRowOptions,
  refusedRows,
  ROW_OPERATION_FAILED,
  ROWS_CHANGED,
  ROWS_NOT_EDITABLE,
  rowsFieldAddressOf,
} from "../../shared/rowOperation.js";

const REFUSAL_OF_REASON: Readonly<Record<string, VeRowRefusal>> = {
  changed: ROWS_CHANGED,
  locked: ROWS_NOT_EDITABLE,
  "no-drafts": ROWS_NOT_EDITABLE,
  "not-editable": ROWS_NOT_EDITABLE,
  "signed-out": ROWS_NOT_EDITABLE,
};

const refusalIn = (answer: unknown): VeRowOperationAnswer => {
  if (!isPlainObject(answer)) return refusedRows(ROW_OPERATION_FAILED);
  if (typeof answer.refusal === "string") return readRowOperationAnswer(answer);
  return refusedRows(REFUSAL_OF_REASON[String(answer.reason)] ?? ROW_OPERATION_FAILED);
};

const rowIdsIn = (answer: unknown): string[] | null => {
  const rowIds = isPlainObject(answer) ? answer.rowIds : null;
  return Array.isArray(rowIds) && rowIds.every((id) => typeof id === "string") ? rowIds : null;
};

export const ROW_OPTIONS_KEPT_MS = 30_000;

export const UNANSWERED_ROW_OPTIONS_KEPT_MS = 5000;

export const BLOCK_TEMPLATES_KEPT_MS = 60_000;

type Kept<Answer> = { answer: Promise<Answer>; until: number };

const optionsIn = (answer: unknown): VeRowOptions | null =>
  isPlainObject(answer) ? readRowOptions(answer.options) : null;

const isSameList = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((id, index) => id === other[index]);

export function endpointRowExecutor(
  caller: EndpointCaller,
  afterAWrite: (field: VeRowsField) => void = () => undefined
): RowExecutor {
  const knownRows = new Map<string, string[]>();
  const rowsOfUnansweredOperations = new Map<string, string[]>();
  const keptOptions = new Map<string, Kept<VeRowOptions | null>>();
  const keptTemplates = new Map<string, Kept<VeBlockTemplateOption[] | null>>();

  const keptAnswerOf = <Answer>(
    kept: Map<string, Kept<Answer>>,
    address: string
  ): Promise<Answer> | null => {
    const known = kept.get(address);
    return known && Date.now() < known.until ? known.answer : null;
  };

  const keepOptions = (address: string, options: VeRowOptions) =>
    keptOptions.set(address, {
      answer: Promise.resolve(options),
      until: Date.now() + ROW_OPTIONS_KEPT_MS,
    });

  const askOptions = async (field: VeRowsField): Promise<VeRowOptions | null> => {
    const { answer, ok } = await caller.post(VE_ROW_OPTIONS_PATH, field);
    const options = ok ? optionsIn(answer) : null;
    if (options) knownRows.set(rowsFieldAddressOf(field), options.rowIds);
    return options;
  };

  const askOptionsAgain = (field: VeRowsField): Promise<VeRowOptions | null> => {
    const address = rowsFieldAddressOf(field);
    const answer = askOptions(field);
    const asked = { answer, until: Date.now() + ROW_OPTIONS_KEPT_MS };
    keptOptions.set(address, asked);
    const keepBrieflyIfUnanswered = async () => {
      if ((await answer) === null) asked.until = Date.now() + UNANSWERED_ROW_OPTIONS_KEPT_MS;
    };
    void keepBrieflyIfUnanswered();
    return answer;
  };

  const askTemplates = async (field: VeRowsField): Promise<VeBlockTemplateOption[] | null> => {
    const { answer, ok } = await caller.post(VE_BLOCK_TEMPLATES_PATH, field);
    return ok ? readBlockTemplateOptions(answer) : null;
  };

  const baseOf = async (field: VeRowsField): Promise<string[] | VeRowRefusal> => {
    const address = rowsFieldAddressOf(field);
    const unanswered = rowsOfUnansweredOperations.get(address);
    const known = unanswered ? undefined : knownRows.get(address);
    if (known) return known;
    const options = await askOptionsAgain(field);
    if (!options) return ROW_OPERATION_FAILED;
    if (!unanswered) return options.rowIds;
    rowsOfUnansweredOperations.delete(address);
    if (isSameList(unanswered, options.rowIds)) return options.rowIds;
    afterAWrite(field);
    return ROWS_CHANGED;
  };

  return {
    async operate(field, operation) {
      const address = rowsFieldAddressOf(field);
      keptOptions.delete(address);
      const base = await baseOf(field);
      if (typeof base === "string") return refusedRows(base);
      const { answer, ok } = await caller.post(VE_ROW_OPERATION_PATH, {
        ...field,
        base,
        operation,
        operationId: newRowId(),
      });
      if (!isPlainObject(answer)) {
        rowsOfUnansweredOperations.set(address, base);
        return refusedRows(ROW_OPERATION_FAILED);
      }
      if (!ok || answer.ok !== true) return refusalIn(answer);
      const rowIds = rowIdsIn(answer);
      if (rowIds) knownRows.set(address, rowIds);
      else knownRows.delete(address);
      const options = optionsIn(answer);
      if (options && rowIds && isSameList(options.rowIds, rowIds)) keepOptions(address, options);
      afterAWrite(field);
      return readRowOperationAnswer(answer);
    },
    savesADraft: true,
    showAgain: afterAWrite,
    optionsOf: (field) =>
      keptAnswerOf(keptOptions, rowsFieldAddressOf(field)) ?? askOptionsAgain(field),
    templatesOf(field) {
      const address = rowsFieldAddressOf(field);
      const kept = keptAnswerOf(keptTemplates, address);
      if (kept) return kept;
      const answer = askTemplates(field);
      keptTemplates.set(address, { answer, until: Date.now() + BLOCK_TEMPLATES_KEPT_MS });
      return answer;
    },
  };
}
