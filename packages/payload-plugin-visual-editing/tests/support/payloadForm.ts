import type { FormState } from "payload";

import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type {
  RowActions,
  RowTemplates,
  TurnOfARowOperation,
} from "../../src/admin/inlineEditing/rowOperation";

import { turnOfARowOperation } from "../../src/admin/inlineEditing/rowOperation";

export const emptyRowBuilder: RowTemplates = {
  dataOf: async () => null,
  stateOf: async () => ({}),
};

export const turnOf = (builder: RowTemplates = emptyRowBuilder): TurnOfARowOperation =>
  turnOfARowOperation(builder);

type FieldReducer = (state: FormState, action: object) => FormState;

export type PayloadForm = {
  actions: RowActions;
  read(): FormState;
  valueAt(formPath: string): unknown;
  rowIdsOf(formPath: string): string[];
  applyLater(ms: number): void;
  settleByItself(settles: boolean): void;
  mergeFromTheServer(serverState: FormState): void;
};

const FIELD_REDUCER_OF_PAYLOAD = "../../forms/Form/fieldReducer.js";

const loadFieldReducer = async (): Promise<FieldReducer> => {
  const entryOfTheUi = createRequire(import.meta.url).resolve("@payloadcms/ui");
  const reducerFile = path.resolve(path.dirname(entryOfTheUi), FIELD_REDUCER_OF_PAYLOAD);
  const loaded = (await import(pathToFileURL(reducerFile).href)) as { fieldReducer: FieldReducer };
  return loaded.fieldReducer;
};

const loadedRowsOf = (formState: FormState): FormState =>
  Object.fromEntries(
    Object.entries(formState)
      .filter(([, field]) => field.rows)
      .map(([formPath, field]) => [
        formPath,
        { rows: field.rows?.map(({ id }) => ({ id, isLoading: false })) },
      ])
  );

export const payloadFormOf = async (initialState: FormState): Promise<PayloadForm> => {
  const fieldReducer = await loadFieldReducer();
  let state = structuredClone(initialState);
  let appliedAfterMs: number | null = null;
  let settlesByItself = true;

  const mergeFromTheServer = (serverState: FormState) => {
    state = fieldReducer(state, {
      prevStateRef: { current: state },
      serverState,
      type: "MERGE_SERVER_STATE",
    });
  };

  const dispatch = (action: object) => {
    const apply = () => {
      state = fieldReducer(state, action);
      if (settlesByItself) mergeFromTheServer(loadedRowsOf(state));
    };
    if (appliedAfterMs === null) apply();
    else setTimeout(apply, appliedAfterMs);
  };

  return {
    actions: {
      add: ({ blockType, path: formPath, rowIndex, subFieldState }) =>
        dispatch({ blockType, path: formPath, rowIndex, subFieldState, type: "ADD_ROW" }),
      duplicate: ({ path: formPath, rowIndex }) =>
        dispatch({ path: formPath, rowIndex, type: "DUPLICATE_ROW" }),
      move: ({ moveFromIndex, moveToIndex, path: formPath }) =>
        dispatch({ moveFromIndex, moveToIndex, path: formPath, type: "MOVE_ROW" }),
      remove: ({ path: formPath, rowIndex }) =>
        dispatch({ path: formPath, rowIndex, type: "REMOVE_ROW" }),
      set: ({ path: formPath, value }) => dispatch({ path: formPath, type: "UPDATE", value }),
    },
    applyLater(ms) {
      appliedAfterMs = ms;
    },
    mergeFromTheServer,
    read: () => state,
    settleByItself(settles) {
      settlesByItself = settles;
    },
    rowIdsOf: (formPath) => (state[formPath]?.rows ?? []).map(({ id }) => id),
    valueAt: (formPath) => state[formPath]?.value,
  };
};
