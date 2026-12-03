import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormFocusSync } from "../../src/admin/FormFocusSync";
import { focusedBlockKeyOf } from "../../src/admin/focusedBlock";

const PREVIEW_ORIGIN = "https://site.example";

const FORM = {
  blocks: { rows: [{ id: "aaa" }, { id: "bbb" }] },
  "blocks.1.cards": { rows: [{ id: "c1" }, { id: "c2" }] },
};

const admin = vi.hoisted(() => {
  const postMessage = vi.fn();
  const frame = { contentWindow: { postMessage } };
  return { frame, iframeRef: { current: frame }, postToPreview: postMessage };
});

vi.mock("@payloadcms/ui", () => ({
  useDocumentInfo: () => ({ collectionSlug: "page", id: 7 }),
  useForm: () => ({ getFields: () => FORM }),
  useLivePreviewContext: () => ({
    iframeRef: admin.iframeRef,
    isLivePreviewing: true,
    popupRef: { current: null },
    previewWindowType: "iframe",
    url: `${PREVIEW_ORIGIN}/en/home`,
  }),
  useLocale: () => ({ code: "en" }),
}));

const revealing = vi.hoisted(() => ({ is: false }));

vi.mock("../../src/admin/expandAndFocus", () => ({ isRevealing: () => revealing.is }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const SETTLE_MS = 150;

describe("the key of the block the editor works on in the form", () => {
  const form = document.createElement("div");

  const field = (containerIds: string[]) => {
    form.innerHTML = "";
    let parent: HTMLElement = form;
    for (const id of containerIds) {
      const container = document.createElement("div");
      container.id = id;
      parent.append(container);
      parent = container;
    }
    const input = document.createElement("input");
    parent.append(input);
    return input;
  };

  it("is that of the row by its id, not its index", () => {
    expect(focusedBlockKeyOf(field(["blocks-row-0"]), FORM)).toBe("blocks.aaa");
    expect(focusedBlockKeyOf(field(["blocks-row-1"]), FORM)).toBe("blocks.bbb");
  });

  it("is that of the deepest row when the field is in a row of a nested array", () => {
    expect(focusedBlockKeyOf(field(["blocks-row-1", "blocks-1-cards-row-1"]), FORM)).toBe(
      "blocks.bbb.cards.c2"
    );
  });

  it("is that of the outer row for a field beside the nested rows", () => {
    expect(focusedBlockKeyOf(field(["blocks-row-1"]), FORM)).toBe("blocks.bbb");
  });

  it("is none outside a row, or for a row the form does not hold", () => {
    expect(focusedBlockKeyOf(field(["title-wrapper"]), FORM)).toBeNull();
    expect(focusedBlockKeyOf(field(["blocks-row-9"]), FORM)).toBeNull();
  });
});

describe("FormFocusSync", () => {
  let root: Root;
  let container: HTMLElement;
  let row: HTMLElement;
  let input: HTMLInputElement;

  const render = (syncScroll?: boolean) =>
    act(() => root.render(<FormFocusSync {...(syncScroll === undefined ? {} : { syncScroll })} />));

  beforeEach(() => {
    vi.useFakeTimers();
    admin.postToPreview.mockClear();
    revealing.is = false;
    container = document.createElement("div");
    document.body.append(container);
    row = document.createElement("div");
    row.id = "blocks-row-1";
    input = document.createElement("input");
    row.append(input);
    document.body.append(row);
    root = createRoot(container);
    render();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    row.remove();
    vi.useRealTimers();
  });

  const settle = () => act(() => vi.advanceTimersByTimeAsync(SETTLE_MS));

  it("tells the preview which block a focus in a row of the form is in, once it settles", async () => {
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(admin.postToPreview).not.toHaveBeenCalled();

    await settle();

    expect(admin.postToPreview).toHaveBeenCalledTimes(1);
    expect(admin.postToPreview).toHaveBeenCalledWith(
      {
        collectionSlug: "page",
        docId: "7",
        key: "blocks.bbb",
        kind: "collection",
        locale: "en",
        type: "ve:focus-block",
      },
      PREVIEW_ORIGIN
    );
  });

  it("tells it for a click on the header of a row too, and sends one message for a burst", async () => {
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));

    await settle();

    expect(admin.postToPreview).toHaveBeenCalledTimes(1);
  });

  it("says nothing for a focus outside a row, or while the admin opens a field the page asked for", async () => {
    const outside = document.createElement("input");
    document.body.append(outside);
    outside.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).not.toHaveBeenCalled();

    revealing.is = true;
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).not.toHaveBeenCalled();
    outside.remove();
  });

  it("says nothing where the option is off", async () => {
    render(false);

    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();

    expect(admin.postToPreview).not.toHaveBeenCalled();
  });
});
