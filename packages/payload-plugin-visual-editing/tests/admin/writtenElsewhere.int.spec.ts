import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type FormWrittenElsewhere,
  watchWrittenElsewhere,
} from "../../src/admin/inlineEditing/writtenElsewhere";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection", locale: "en" } as const;

const LOADED_AT = Date.UTC(2026, 11, 9, 10, 0, 0);

const storedAt = (time: number) => ({ id: 7, layout: [], updatedAt: new Date(time).toISOString() });

const formOf = (changes: Partial<FormWrittenElsewhere> = {}): FormWrittenElsewhere => ({
  document: () => PAGE,
  isModified: () => false,
  isSaving: () => false,
  reload: vi.fn(async () => undefined),
  savedAt: () => LOADED_AT,
  tellEditsDropped: vi.fn(),
  warn: vi.fn(),
  ...changes,
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the open form of a document written in another window", () => {
  let stop: (() => void) | null = null;
  const sent = vi.fn(async () => new Response("{}", { status: 200 }));

  beforeEach(() => {
    window.fetch = sent;
  });

  afterEach(() => {
    stop?.();
    sent.mockClear();
  });

  const autosave = () => window.fetch("/api/pages/7?autosave=true&draft=true", { method: "PATCH" });

  const comeBack = async () => {
    window.dispatchEvent(new Event("focus"));
    await settle();
  };

  it("reloads the form with the stored document once the admin is back in view", async () => {
    const stored = storedAt(LOADED_AT + 5000);
    const readStored = vi.fn(async () => stored);
    const form = formOf();
    stop = watchWrittenElsewhere(window, form, readStored);

    await comeBack();

    expect(readStored).toHaveBeenCalledWith(PAGE);
    expect(form.reload).toHaveBeenCalledWith(stored);
    expect(form.warn).not.toHaveBeenCalled();
  });

  it("leaves the form as it is when nothing newer was stored", async () => {
    const form = formOf();
    stop = watchWrittenElsewhere(window, form, async () => storedAt(LOADED_AT));

    await comeBack();

    expect(form.reload).not.toHaveBeenCalled();
    expect(form.warn).not.toHaveBeenCalled();
  });

  it("warns once, without losing the unsaved changes of the editor, when the form holds some", async () => {
    const form = formOf({ isModified: () => true });
    stop = watchWrittenElsewhere(window, form, async () => storedAt(LOADED_AT + 5000));

    await comeBack();
    await comeBack();

    expect(form.reload).not.toHaveBeenCalled();
    expect(form.warn).toHaveBeenCalledTimes(1);
  });

  it("does not ask while the form saves", async () => {
    const readStored = vi.fn(async () => storedAt(LOADED_AT + 5000));
    const form = formOf({ isSaving: () => true });
    stop = watchWrittenElsewhere(window, form, readStored);

    await comeBack();

    expect(readStored).not.toHaveBeenCalled();
    expect(form.reload).not.toHaveBeenCalled();
  });

  it("does nothing when the document could not be read", async () => {
    const form = formOf();
    stop = watchWrittenElsewhere(window, form, async () => null);

    await comeBack();

    expect(form.reload).not.toHaveBeenCalled();
    expect(form.warn).not.toHaveBeenCalled();
  });

  it("stops asking once it is stopped", async () => {
    const readStored = vi.fn(async () => storedAt(LOADED_AT + 5000));
    watchWrittenElsewhere(window, formOf(), readStored)();

    await comeBack();

    expect(readStored).not.toHaveBeenCalled();
  });

  it("keeps an autosave started during the check from writing the rows it held before", async () => {
    const stored = storedAt(LOADED_AT + 5000);
    let answer: (value: typeof stored) => void = () => undefined;
    const form = formOf();
    stop = watchWrittenElsewhere(
      window,
      form,
      () =>
        new Promise((resolve) => {
          answer = resolve;
        })
    );

    window.dispatchEvent(new Event("focus"));
    const saving = autosave();
    answer(stored);
    const response = await saving;

    expect(sent).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({ doc: stored, message: "" });
    expect(form.reload).toHaveBeenCalledWith(stored);
  });

  it("lets an autosave started during the check go once nothing newer was stored", async () => {
    let answer: (value: ReturnType<typeof storedAt>) => void = () => undefined;
    stop = watchWrittenElsewhere(
      window,
      formOf(),
      () =>
        new Promise((resolve) => {
          answer = resolve;
        })
    );

    window.dispatchEvent(new Event("focus"));
    const saving = autosave();
    answer(storedAt(LOADED_AT));
    await saving;

    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("tells the editor what was typed during the check was not kept", async () => {
    let isModified = false;
    let answer: (value: ReturnType<typeof storedAt>) => void = () => undefined;
    const form = formOf({ isModified: () => isModified });
    stop = watchWrittenElsewhere(
      window,
      form,
      () =>
        new Promise((resolve) => {
          answer = resolve;
        })
    );

    window.dispatchEvent(new Event("focus"));
    isModified = true;
    answer(storedAt(LOADED_AT + 5000));
    await settle();

    expect(form.reload).toHaveBeenCalled();
    expect(form.tellEditsDropped).toHaveBeenCalledTimes(1);
    expect(form.warn).not.toHaveBeenCalled();
  });

  it("compares the stored document with the save the form knew when the check began", async () => {
    let knownSavedAt = LOADED_AT;
    let answer: (value: ReturnType<typeof storedAt>) => void = () => undefined;
    const form = formOf({ savedAt: () => knownSavedAt });
    stop = watchWrittenElsewhere(
      window,
      form,
      () =>
        new Promise((resolve) => {
          answer = resolve;
        })
    );

    window.dispatchEvent(new Event("focus"));
    knownSavedAt = LOADED_AT + 9000;
    answer(storedAt(LOADED_AT + 5000));
    await settle();

    expect(form.reload).toHaveBeenCalled();
  });

  it("does not check a form that knows no save of its document", async () => {
    const form = formOf({ savedAt: () => null });
    stop = watchWrittenElsewhere(window, form, async () => storedAt(LOADED_AT + 5000));

    await comeBack();

    expect(form.reload).not.toHaveBeenCalled();
    expect(form.warn).not.toHaveBeenCalled();
  });
});
