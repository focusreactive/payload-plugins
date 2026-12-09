import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { FormState } from "payload";
import { act, createElement, useCallback, useReducer, useRef } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PanelStack } from "../src/hooks/usePanelStack.js";
import type { ResolveRowChain } from "../src/hooks/useRowChainResolver.js";
import type { RowLevel } from "../src/lib/resolveRowChain.js";

type FieldReducer = (state: FormState, action: object) => FormState;

type FormProviders = {
  Fields: (props: { value: unknown; children?: ReactNode }) => ReactNode;
  Form: (props: { value: unknown; children?: ReactNode }) => ReactNode;
};

const payloadUi = vi.hoisted(() => ({ providers: null as FormProviders | null }));

vi.mock("@payloadcms/ui", async () => {
  const selectors = await import("use-context-selector");
  const react = await import("react");
  const FieldsContext = selectors.createContext<unknown>([{}, () => null]);
  const FormContext = react.createContext<unknown>({});
  payloadUi.providers = {
    Fields: FieldsContext.Provider as FormProviders["Fields"],
    Form: FormContext.Provider as FormProviders["Form"],
  };
  return {
    useForm: () => react.useContext(FormContext),
    useFormFields: (select: (context: unknown) => unknown) =>
      selectors.useContextSelector(FieldsContext, select),
  };
});

const { usePanelStack } = await import("../src/hooks/usePanelStack.js");

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const FIELD_REDUCER_OF_PAYLOAD = "../../forms/Form/fieldReducer.js";

const loadFieldReducer = async (): Promise<FieldReducer> => {
  const entryOfTheUi = createRequire(import.meta.url).resolve("@payloadcms/ui");
  const reducerFile = path.resolve(path.dirname(entryOfTheUi), FIELD_REDUCER_OF_PAYLOAD);
  const loaded = (await import(pathToFileURL(reducerFile).href)) as { fieldReducer: FieldReducer };
  return loaded.fieldReducer;
};

const value = (text: string) => ({ value: text });

const FORM_STATE = {
  sections: {
    rows: [
      { blockType: "numbers", id: "numbers" },
      { blockType: "text", id: "first" },
      { blockType: "text", id: "second" },
      { blockType: "cards", id: "cards" },
    ],
    value: 4,
  },
  "sections.0.id": value("numbers"),
  "sections.1.id": value("first"),
  "sections.2.id": value("second"),
  "sections.2.title": value("Second"),
  "sections.3.id": value("cards"),
  "sections.3.items": { rows: [{ id: "one" }, { id: "two" }], value: 2 },
  "sections.3.items.0.id": value("one"),
  "sections.3.items.1.id": value("two"),
  "sections.3.title": value("Cards"),
} as unknown as FormState;

const levelsOfPath = (rowPath: string): RowLevel[] => {
  const segments = rowPath.split(".");
  const levels: RowLevel[] = [];
  for (let end = 2; end <= segments.length; end += 2) {
    levels.push({
      fieldPath: segments.slice(0, end - 1).join("."),
      rowIndex: Number(segments[end - 1]),
      rowPath: segments.slice(0, end).join("."),
    } as RowLevel);
  }
  return levels;
};

describe("the panels open over the rows of a form", () => {
  let root: Root;
  let stack: PanelStack;
  let dispatch: (action: object) => void;
  let blockTypesAsked: (string | undefined)[];

  const resolve: ResolveRowChain = (rowPath, getBlockType) => {
    const levels = levelsOfPath(rowPath);
    blockTypesAsked = levels.map((level) => getBlockType?.(level));
    return { complete: true, levels };
  };

  const rowPaths = () => stack.levels.map((level) => level.rowPath);

  const acting = (change: () => void) =>
    act(async () => {
      change();
      await Promise.resolve();
    });

  beforeEach(async () => {
    const fieldReducer = await loadFieldReducer();
    const providers = payloadUi.providers as FormProviders;
    const Probe = () => {
      stack = usePanelStack({ onRowOpened: () => undefined, resolve });
      return null;
    };
    const probe = createElement(Probe);
    const Form = () => {
      const [state, dispatchFields] = useReducer(fieldReducer, FORM_STATE);
      const latest = useRef(state);
      latest.current = state;
      dispatch = dispatchFields;
      const getFields = useCallback(() => latest.current, []);
      const form = useRef({ dispatchFields, getFields }).current;
      return createElement(
        providers.Form,
        { value: form },
        createElement(providers.Fields, { value: [state, dispatchFields] }, probe)
      );
    };
    root = createRoot(document.createElement("div"));
    await acting(() => root.render(createElement(Form)));
  });

  afterEach(async () => {
    await acting(() => root.unmount());
  });

  it("open over the row at the path, with the block type the row has", async () => {
    await acting(() => stack.openRow("sections.2"));

    expect(rowPaths()).toEqual(["sections.2"]);
    expect(blockTypesAsked).toEqual(["text"]);
  });

  it("follow their row to the index it is moved to", async () => {
    await acting(() => stack.openRow("sections.2"));

    await acting(() =>
      dispatch({ moveFromIndex: 2, moveToIndex: 0, path: "sections", type: "MOVE_ROW" })
    );

    expect(rowPaths()).toEqual(["sections.0"]);
    expect(blockTypesAsked).toEqual(["text"]);
  });

  it("follow their row when a row before it is moved, removed or added", async () => {
    await acting(() => stack.openRow("sections.2"));

    await acting(() => dispatch({ path: "sections", rowIndex: 0, type: "REMOVE_ROW" }));
    expect(rowPaths()).toEqual(["sections.1"]);

    await acting(() => dispatch({ path: "sections", rowIndex: 0, type: "DUPLICATE_ROW" }));
    expect(rowPaths()).toEqual(["sections.2"]);
  });

  it("close when their row is removed, never showing the row that took its index", async () => {
    await acting(() => stack.openRow("sections.2"));

    await acting(() => dispatch({ path: "sections", rowIndex: 2, type: "REMOVE_ROW" }));

    expect(rowPaths()).toEqual([]);
  });

  it("stay closed when a removed row is put back", async () => {
    await acting(() => stack.openRow("sections.2"));
    await acting(() => dispatch({ path: "sections", rowIndex: 2, type: "REMOVE_ROW" }));

    await acting(() =>
      dispatch({
        blockType: "text",
        path: "sections",
        rowIndex: 2,
        subFieldState: { id: value("second") },
        type: "ADD_ROW",
      })
    );

    expect(rowPaths()).toEqual([]);
  });

  it("follow a row inside a row when the outer row moves", async () => {
    await acting(() => stack.openRow("sections.3.items.1"));
    expect(rowPaths()).toEqual(["sections.3", "sections.3.items.1"]);

    await acting(() =>
      dispatch({ moveFromIndex: 3, moveToIndex: 1, path: "sections", type: "MOVE_ROW" })
    );

    expect(rowPaths()).toEqual(["sections.1", "sections.1.items.1"]);
  });

  it("keep the outer panel and close the inner one when the inner row is removed", async () => {
    await acting(() => stack.openRow("sections.3.items.1"));

    await acting(() => dispatch({ path: "sections.3.items", rowIndex: 1, type: "REMOVE_ROW" }));

    expect(rowPaths()).toEqual(["sections.3"]);
  });

  it("keep the first panels when asked to", async () => {
    await acting(() => stack.openRow("sections.3.items.1"));

    await acting(() => stack.keepPanels(1));
    expect(rowPaths()).toEqual(["sections.3"]);

    await acting(() => stack.closeAll());
    expect(rowPaths()).toEqual([]);
  });
});
