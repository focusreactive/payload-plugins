import { afterEach, describe, expect, it, vi } from "vitest";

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
  warn: vi.fn(),
  ...changes,
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the open form of a document written in another window", () => {
  let stop: (() => void) | null = null;

  afterEach(() => stop?.());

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
    expect(form.reload).toHaveBeenCalledWith(stored, LOADED_AT + 5000);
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
});
