import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StatusNotice } from "../../src/client/inlineEditing/saveStatus";
import type { RowExecutor } from "../../src/client/rows/rowExecutor";
import type { RowOperations, RowsDone } from "../../src/client/rows/rowOperations";
import { inverseOf } from "../../src/shared/rowOperation";
import type { VeRowOperation, VeRowOperationAnswer } from "../../src/shared/protocol";

import {
  createRowOperations,
  MOVES_UNDONE_TOGETHER_MS,
  PENDING_TOLD_AFTER_MS,
} from "../../src/client/rows/rowOperations";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const LAYOUT = { ...PAGE, path: "layout" };

const LAYOUT_IN_ENGLISH = { ...LAYOUT, locale: "en" };

describe("the operation that takes one back", () => {
  it("moves a moved row the other way", () => {
    expect(inverseOf({ by: -1, rowId: "b", type: "move" }, { ok: true })).toEqual({
      by: 1,
      rowId: "b",
      type: "move",
    });
  });

  it("removes the copy of a duplicated row", () => {
    expect(inverseOf({ rowId: "b", type: "duplicate" }, { newRowId: "copy", ok: true })).toEqual({
      rowId: "copy",
      type: "remove",
    });
  });

  it("restores a removed row by the token its owner answered", () => {
    expect(inverseOf({ rowId: "b", type: "remove" }, { ok: true, restoreToken: "t-1" })).toEqual({
      token: "t-1",
      type: "restore",
    });
  });

  it("removes an added row", () => {
    const added: VeRowOperation = { beside: "a", blockType: "hero", side: "after", type: "add" };

    expect(inverseOf(added, { newRowId: "new", ok: true })).toEqual({
      rowId: "new",
      type: "remove",
    });
  });

  it("shows a hidden row again", () => {
    expect(inverseOf({ hidden: true, rowId: "b", type: "setVisibility" }, { ok: true })).toEqual({
      hidden: false,
      rowId: "b",
      type: "setVisibility",
    });
  });

  it("is none when the owner did not name the new row or the removed value", () => {
    expect(inverseOf({ rowId: "b", type: "duplicate" }, { ok: true })).toBeNull();
    expect(inverseOf({ rowId: "b", type: "remove" }, { ok: true })).toBeNull();
  });
});

const LAUNCH_HERO = { blockType: "hero", id: "t-1", label: "Launch hero" };

describe("row operations of the page", () => {
  let answers: VeRowOperationAnswer[];
  let operated: { field: object; operation: VeRowOperation }[];
  let executor: RowExecutor | null;
  let notices: StatusNotice[];
  let done: RowsDone[];
  let operations: RowOperations;

  const lastNotice = () => notices.at(-1) as StatusNotice;

  beforeEach(() => {
    answers = [];
    operated = [];
    notices = [];
    done = [];
    executor = {
      operate: (field, operation) => {
        operated.push({ field, operation });
        return Promise.resolve(answers.shift() ?? { ok: true });
      },
      optionsOf: vi.fn(() => Promise.resolve(null)),
      templatesOf: vi.fn(() => Promise.resolve([LAUNCH_HERO])),
    };
    operations = createRowOperations({
      executorOf: () => executor,
      getLocale: () => "en",
      notify: (notice) => notices.push(notice),
    });
    operations.onDone((rows) => done.push(rows));
  });

  it("are offered for a document only while something can execute them", () => {
    expect(operations.isOfferedFor(PAGE)).toBe(true);

    executor = null;

    expect(operations.isOfferedFor(PAGE)).toBe(false);
  });

  it("go to the executor of the document with the locale of the page", async () => {
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });

    expect(operated).toEqual([
      { field: LAYOUT_IN_ENGLISH, operation: { by: 1, rowId: "a", type: "move" } },
    ]);
  });

  it("ask the options of a field in the locale of the page", async () => {
    await operations.optionsOf(LAYOUT, "a");

    expect(executor?.optionsOf).toHaveBeenCalledWith(LAYOUT_IN_ENGLISH, "a");
  });

  it("ask the templates of a field in the locale of the page", async () => {
    expect(await operations.templatesOf(LAYOUT)).toEqual([LAUNCH_HERO]);
    expect(executor?.templatesOf).toHaveBeenCalledWith(LAYOUT_IN_ENGLISH);
  });

  it("ask the executor of the document to prepare a new row in the locale of the page", () => {
    const prepare = vi.fn();
    executor = { ...executor!, prepare };

    operations.prepare(LAYOUT, { blockType: "hero", templateId: "launch" });

    expect(prepare).toHaveBeenCalledWith(LAYOUT_IN_ENGLISH, {
      blockType: "hero",
      templateId: "launch",
    });
  });

  it("say what was done, offer Undo and tell which row to follow", async () => {
    const { ok: isDone } = await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });

    expect(isDone).toBe(true);
    expect(lastNotice()).toMatchObject({ action: { label: "Undo" }, label: "Moved" });
    expect(done).toEqual([{ field: LAYOUT_IN_ENGLISH, isNew: false, rowId: "a" }]);
  });

  it("say Hidden for a row that was hidden, with an Undo that shows it, and Shown the other way", async () => {
    await operations.run(LAYOUT, { hidden: true, rowId: "a", type: "setVisibility" });
    expect(lastNotice()).toMatchObject({ action: { label: "Undo" }, label: "Hidden" });

    lastNotice().action?.run();
    await vi.waitFor(() => expect(operated).toHaveLength(2));

    expect(operated[1]?.operation).toEqual({ hidden: false, rowId: "a", type: "setVisibility" });

    await operations.run(LAYOUT, { hidden: false, rowId: "a", type: "setVisibility" });
    expect(lastNotice().label).toBe("Shown");
  });

  it("follow the copy of a duplicated row", async () => {
    answers = [{ newRowId: "copy", ok: true }];

    await operations.run(LAYOUT, { rowId: "a", type: "duplicate" });

    expect(lastNotice().label).toBe("Duplicated");
    expect(done).toEqual([{ field: LAYOUT_IN_ENGLISH, isNew: true, rowId: "copy" }]);
  });

  it("follow no row after a removal", async () => {
    answers = [{ ok: true, restoreToken: "t-1" }];

    await operations.run(LAYOUT, { rowId: "b", type: "remove" });

    expect(lastNotice().label).toBe("Removed");
    expect(done).toEqual([{ field: LAYOUT_IN_ENGLISH, isNew: false, rowId: null }]);
  });

  it("say that a row came back in one language only when its owner says so, instead of Undone", async () => {
    answers = [
      { ok: true, restoreToken: "t-1" },
      { inOneLocaleOnly: true, newRowId: "b", ok: true },
    ];
    await operations.run(LAYOUT, { rowId: "b", type: "remove" });

    lastNotice().action?.run();

    await vi.waitFor(() =>
      expect(lastNotice().label).toBe("Restored in this language only, check the others")
    );
  });

  it("undo a move by the move back, once", async () => {
    await operations.run(LAYOUT, { by: -1, rowId: "b", type: "move" });

    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));

    expect(operated.at(-1)).toEqual({
      field: LAYOUT_IN_ENGLISH,
      operation: { by: 1, rowId: "b", type: "move" },
    });
    expect(lastNotice().action).toBeUndefined();
    expect(done.at(-1)).toEqual({ field: LAYOUT_IN_ENGLISH, isNew: false, rowId: "b" });
  });

  it("foresee every step of an undo at the press, before the owner answers, and settle each with its answer", async () => {
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    const foreseen: VeRowOperation[] = [];
    const settled: VeRowOperationAnswer[] = [];
    operations.foreseeWith((_field, operation) => {
      foreseen.push(operation);
      return { settle: (answer) => settled.push(answer) };
    });
    answers = [{ ok: true }, { ok: false, refusal: "changed" }];

    lastNotice().action?.run();

    expect(foreseen).toEqual([
      { by: -1, rowId: "a", type: "move" },
      { by: -1, rowId: "a", type: "move" },
    ]);
    expect(settled).toEqual([]);
    await vi.waitFor(() => expect(settled).toHaveLength(2));
    expect(settled).toEqual([{ ok: true }, { ok: false, refusal: "changed" }]);
  });

  it("undo every move of a series of moves of one row, the latest first", async () => {
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    await operations.run(LAYOUT, { by: -1, rowId: "a", type: "move" });
    operated = [];

    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));

    expect(operated.map(({ operation }) => operation)).toEqual([
      { by: 1, rowId: "a", type: "move" },
      { by: -1, rowId: "a", type: "move" },
      { by: -1, rowId: "a", type: "move" },
    ]);
  });

  it("undo only the latest move once another row or another operation came between", async () => {
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    await operations.run(LAYOUT, { by: 1, rowId: "b", type: "move" });
    operated = [];
    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));
    expect(operated.map(({ operation }) => operation)).toEqual([
      { by: -1, rowId: "b", type: "move" },
    ]);

    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    answers = [{ newRowId: "copy", ok: true }];
    await operations.run(LAYOUT, { rowId: "c", type: "duplicate" });
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    operated = [];
    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));

    expect(operated).toHaveLength(1);
  });

  it("undo only the latest move of a row once the Undo of the moves before it is no longer offered", async () => {
    vi.useFakeTimers();
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    vi.advanceTimersByTime(MOVES_UNDONE_TOGETHER_MS + 1);
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    operated = [];

    lastNotice().action?.run();
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();

    expect(operated).toHaveLength(1);
  });

  it("run an Undo once, however often it is pressed", async () => {
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    const { action } = lastNotice();
    operated = [];

    action?.run();
    action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));

    expect(operated).toHaveLength(2);
  });

  it("offer no Undo for an operation that could not be taken back", async () => {
    answers = [{ newRowId: "first", ok: true }];

    await operations.run(LAYOUT, { beside: null, side: "before", type: "add" }, false);

    expect(lastNotice()).toEqual({ label: "Added" });
  });

  it("start a new series of moves after any other operation, also one without an Undo", async () => {
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    answers = [{ ok: true }];
    await operations.run(LAYOUT, { rowId: "c", type: "duplicate" });
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    operated = [];

    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));

    expect(operated).toHaveLength(1);
  });

  it("stop the undo of a series at the first move that is refused", async () => {
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    operated = [];
    answers = [{ ok: true }, { ok: false, refusal: "changed" }];

    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().hasFailed).toBe(true));

    expect(operated).toHaveLength(2);
    expect(lastNotice().label).toBe("Changed elsewhere, reload the page");
  });

  it("undo a removal by the token of the removed row, and follow the row it brings back", async () => {
    answers = [
      { ok: true, restoreToken: "t-1" },
      { newRowId: "b", ok: true },
    ];
    await operations.run(LAYOUT, { rowId: "b", type: "remove" });

    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));

    expect(operated.at(-1)?.operation).toEqual({ token: "t-1", type: "restore" });
    expect(done.at(-1)).toEqual({ field: LAYOUT_IN_ENGLISH, isNew: false, rowId: "b" });
  });

  it("undo a duplication by removing the copy", async () => {
    answers = [{ newRowId: "copy", ok: true }];
    await operations.run(LAYOUT, { rowId: "a", type: "duplicate" });

    lastNotice().action?.run();
    await vi.waitFor(() => expect(lastNotice().label).toBe("Undone"));

    expect(operated.at(-1)?.operation).toEqual({ rowId: "copy", type: "remove" });
  });

  it("offer no Undo when the owner did not say how to take the operation back", async () => {
    answers = [{ ok: true }];

    await operations.run(LAYOUT, { rowId: "a", type: "duplicate" });

    expect(lastNotice().action).toBeUndefined();
  });

  it("say a row that is gone was changed elsewhere and ask to reload", async () => {
    answers = [{ ok: false, refusal: "changed" }];

    const { ok: isDone } = await operations.run(LAYOUT, { by: 1, rowId: "gone", type: "move" });

    expect(isDone).toBe(false);
    expect(lastNotice()).toEqual({
      asksToReload: true,
      hasFailed: true,
      id: "save.changed",
      label: "Changed elsewhere, reload the page",
    });
    expect(done).toEqual([]);
  });

  it.each([
    ["limit", "rows.limit", "The row limit of this field is reached"],
    ["edge", "rows.edge", "This row cannot move any further"],
    ["not-editable", "rows.notEditable", "These rows cannot be changed here"],
    ["failed", "rows.failed", "Not done"],
  ] as const)("say why an operation refused as %s was not done", async (refusal, id, label) => {
    answers = [{ ok: false, refusal }];

    await operations.run(LAYOUT, { rowId: "a", type: "duplicate" });

    expect(lastNotice()).toEqual({ asksToReload: false, hasFailed: true, id, label });
  });

  it("say an undo that was refused failed", async () => {
    answers = [{ ok: true }, { ok: false, refusal: "changed" }];
    await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });

    lastNotice().action?.run();

    await vi.waitFor(() => expect(lastNotice().hasFailed).toBe(true));
    expect(done).toHaveLength(1);
  });

  describe("whose answer takes a while", () => {
    let answer: (given: VeRowOperationAnswer) => void;

    beforeEach(() => {
      vi.useFakeTimers();
      executor = {
        operate: () =>
          new Promise<VeRowOperationAnswer>((resolve) => {
            answer = resolve;
          }),
        optionsOf: () => Promise.resolve(null),
        templatesOf: () => Promise.resolve([]),
      };
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("say nothing at first, then that the operation is on its way, with nothing to press", async () => {
      const ran = operations.run(LAYOUT, {
        beside: "a",
        blockType: "hero",
        side: "after",
        type: "add",
      });

      await vi.advanceTimersByTimeAsync(PENDING_TOLD_AFTER_MS - 1);
      expect(notices).toEqual([]);

      await vi.advanceTimersByTimeAsync(1);
      expect(notices).toEqual([{ isPending: true, label: "Adding…" }]);

      answer({ newRowId: "new", ok: true });
      await ran;
      expect(lastNotice()).toMatchObject({ label: "Added" });
      expect(notices).toHaveLength(2);
    });

    it("say Hiding or Showing for a row whose visibility is being changed", async () => {
      const hiding = operations.run(LAYOUT, { hidden: true, rowId: "a", type: "setVisibility" });
      await vi.advanceTimersByTimeAsync(PENDING_TOLD_AFTER_MS);
      expect(lastNotice().label).toBe("Hiding…");
      answer({ ok: true });
      await hiding;

      const showing = operations.run(LAYOUT, { hidden: false, rowId: "a", type: "setVisibility" });
      await vi.advanceTimersByTimeAsync(PENDING_TOLD_AFTER_MS);
      expect(lastNotice().label).toBe("Showing…");
      answer({ ok: true });
      await showing;
    });

    it("say so for each kind of operation, and then why it was refused", async () => {
      const ran = operations.run(LAYOUT, { rowId: "a", type: "duplicate" });
      await vi.advanceTimersByTimeAsync(PENDING_TOLD_AFTER_MS);
      expect(lastNotice().label).toBe("Duplicating…");

      answer({ ok: false, refusal: "busy" });
      await ran;

      expect(lastNotice().label).toBe("Still loading, try again");
    });

    it("say nothing in between for an answer that comes soon", async () => {
      const ran = operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
      await vi.advanceTimersByTimeAsync(PENDING_TOLD_AFTER_MS - 1);
      answer({ ok: true });
      await ran;
      await vi.advanceTimersByTimeAsync(PENDING_TOLD_AFTER_MS);

      expect(notices.map(({ label }) => label)).toEqual(["Moved"]);
    });
  });

  it("run one after the other, an Undo pressed while another operation runs as well", async () => {
    const asked: string[] = [];
    const answerOf: Record<string, (answer: VeRowOperationAnswer) => void> = {};
    executor = {
      operate: (_field, operation) => {
        asked.push(operation.type);
        return new Promise<VeRowOperationAnswer>((resolve) => {
          answerOf[operation.type] = resolve;
        });
      },
      optionsOf: () => Promise.resolve(null),
      templatesOf: () => Promise.resolve([]),
    };
    const moved = operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });
    await vi.waitFor(() => expect(asked).toEqual(["move"]));
    answerOf.move?.({ ok: true });
    await moved;
    const undoTheMove = lastNotice().action;

    const removed = operations.run(LAYOUT, { rowId: "b", type: "remove" });
    await vi.waitFor(() => expect(asked).toEqual(["move", "remove"]));
    undoTheMove?.run();
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(asked).toEqual(["move", "remove"]);

    answerOf.remove?.({ ok: true, restoreToken: "t-1" });
    await removed;
    await vi.waitFor(() => expect(asked).toEqual(["move", "remove", "move"]));
  });

  describe("that save a draft of a document through the endpoint", () => {
    const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
    const LINKS = { ...HEADER, path: "links" };
    const SAVED = { href: "/admin/collections/header/3", name: "Header", open: () => undefined };
    let ofDocuments: RowOperations;

    beforeEach(() => {
      executor = { ...(executor as RowExecutor), savesADraft: true };
      ofDocuments = createRowOperations({
        executorOf: () => executor,
        getLocale: () => "en",
        notify: (notice) => notices.push(notice),
        savedDocumentOf: (document) => (document.collectionSlug === "header" ? SAVED : null),
      });
    });

    it("say which document the draft is of, with the way to open it, and still offer Undo", async () => {
      answers = [{ ok: true, restoreToken: "t-1" }];

      await ofDocuments.run(LINKS, { rowId: "a", type: "remove" });

      expect(lastNotice()).toMatchObject({ action: { label: "Undo" }, document: SAVED });
    });

    it("say only what was done for the document of the page itself", async () => {
      await ofDocuments.run(LAYOUT, { by: 1, rowId: "a", type: "move" });

      expect(lastNotice()).not.toHaveProperty("document");
      expect(lastNotice().label).toBe("Moved");
    });

    it("say that a removal cannot be undone when the endpoint could not carry the row, and offer no Undo", async () => {
      answers = [{ cannotBeUndone: true, ok: true }];

      await ofDocuments.run(LINKS, { rowId: "a", type: "remove" });

      expect(lastNotice().label).toBe("Removed, too large to undo");
      expect(lastNotice()).not.toHaveProperty("action");
      expect(lastNotice()).not.toHaveProperty("document");
    });
  });

  it("run the operations of one document in turn and those of another document meanwhile", async () => {
    const asked: string[] = [];
    executor = {
      operate: (field) => {
        asked.push(field.collectionSlug);
        return new Promise<VeRowOperationAnswer>(() => undefined);
      },
      optionsOf: () => Promise.resolve(null),
      templatesOf: () => Promise.resolve([]),
    };
    const ofTheHeader = {
      collectionSlug: "header",
      docId: "3",
      kind: "collection",
      path: "links",
    } as const;

    void operations.run(ofTheHeader, { rowId: "a", type: "remove" });
    void operations.run(ofTheHeader, { rowId: "b", type: "remove" });
    void operations.run(LAYOUT, { rowId: "a", type: "remove" });

    await vi.waitFor(() => expect(asked).toEqual(["header", "pages"]));
  });

  it("fail without a word to the owner when nothing executes for the document", async () => {
    executor = null;

    const { ok: isDone } = await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" });

    expect(isDone).toBe(false);
    expect(lastNotice().label).toBe("Not done");
    expect(await operations.optionsOf(LAYOUT, "a")).toBeNull();
    expect(await operations.templatesOf(LAYOUT)).toBeNull();
  });

  it("fail when the executor throws", async () => {
    executor = {
      operate: () => Promise.reject(new Error("closed")),
      optionsOf: () => Promise.reject(new Error("closed")),
      templatesOf: () => Promise.reject(new Error("closed")),
    };

    expect((await operations.run(LAYOUT, { by: 1, rowId: "a", type: "move" })).ok).toBe(false);
    expect(await operations.optionsOf(LAYOUT, "a")).toBeNull();
    expect(await operations.templatesOf(LAYOUT)).toBeNull();
  });
});
