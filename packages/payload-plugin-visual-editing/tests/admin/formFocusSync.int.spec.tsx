import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormFocusSync } from "../../src/admin/FormFocusSync";
import { focusedTargetOf } from "../../src/admin/focusedBlock";

const PREVIEW_ORIGIN = "https://site.example";

const FORM = {
  blocks: { rows: [{ id: "aaa" }, { id: "bbb" }] },
  "blocks.0.title": { value: "A" },
  "blocks.1.cards": { rows: [{ id: "c1" }, { id: "c2" }] },
  "blocks.1.cards.1.description": { value: "D" },
  "blocks.1.title": { value: "B" },
  "hero.heading.eyebrow": { value: "E" },
  title: { value: "T" },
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

const revealing = vi.hoisted(() => ({ containers: false, focusIn: "" }));

vi.mock("../../src/admin/expandAndFocus", () => ({
  isFocusOfARevealIn: (target: Element) =>
    revealing.focusIn !== "" && target.closest(`[id="${revealing.focusIn}"]`) !== null,
  isOpeningContainers: () => revealing.containers,
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const SETTLE_MS = 150;

describe("what the editor works on in the form", () => {
  const form = document.createElement("div");

  const inside = (ids: string[]) => {
    form.innerHTML = "";
    let parent: HTMLElement = form;
    for (const id of ids) {
      const container = document.createElement("div");
      container.id = id;
      parent.append(container);
      parent = container;
    }
    const input = document.createElement("input");
    parent.append(input);
    return input;
  };

  it("is the field, with the ids of its rows, for a field in a row", () => {
    expect(focusedTargetOf(inside(["blocks-row-1", "field-blocks__1__title"]), FORM)).toEqual({
      key: "blocks.bbb.title",
      scope: "field",
    });
    expect(focusedTargetOf(inside(["blocks-row-0", "field-blocks__0__title"]), FORM)).toEqual({
      key: "blocks.aaa.title",
      scope: "field",
    });
  });

  it("is the field of a nested row, by the ids of both rows", () => {
    const nested = inside([
      "blocks-row-1",
      "blocks-1-cards-row-1",
      "field-blocks__1__cards__1__description",
    ]);

    expect(focusedTargetOf(nested, FORM)).toEqual({
      key: "blocks.bbb.cards.c2.description",
      scope: "field",
    });
  });

  it("is a field of the top level or of a group, and resolves from inside its widget", () => {
    expect(focusedTargetOf(inside(["field-title"]), FORM)).toEqual({
      key: "title",
      scope: "field",
    });
    expect(
      focusedTargetOf(inside(["field-hero__heading__eyebrow", "lexical-wrapper", "x"]), FORM)
    ).toEqual({ key: "hero.heading.eyebrow", scope: "field" });
  });

  it("is the row, by its id, for a click on its header", () => {
    expect(focusedTargetOf(inside(["field-blocks", "blocks-row-1"]), FORM)).toEqual({
      key: "blocks.bbb",
      scope: "row",
    });
    expect(focusedTargetOf(inside(["blocks-row-1", "blocks-1-cards-row-1"]), FORM)).toEqual({
      key: "blocks.bbb.cards.c2",
      scope: "row",
    });
  });

  it("is none outside a field and a row, or for a row the form does not hold", () => {
    expect(focusedTargetOf(inside(["wrapper"]), FORM)).toBeNull();
    expect(focusedTargetOf(inside(["field-blocks"]), FORM)).toBeNull();
    expect(focusedTargetOf(inside(["blocks-row-9"]), FORM)).toBeNull();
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
    revealing.containers = false;
    revealing.focusIn = "";
    container = document.createElement("div");
    document.body.append(container);
    row = document.createElement("div");
    row.id = "blocks-row-1";
    const fieldWrapper = document.createElement("div");
    fieldWrapper.id = "field-blocks__1__title";
    input = document.createElement("input");
    fieldWrapper.append(input);
    row.append(fieldWrapper);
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
        key: "blocks.bbb.title",
        kind: "collection",
        locale: "en",
        scope: "field",
        type: "ve:focus-block",
      },
      PREVIEW_ORIGIN
    );
  });

  it("tells the row for a click on its header, and sends one message for a burst", async () => {
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).toHaveBeenCalledWith(
      expect.objectContaining({ key: "blocks.bbb", scope: "row" }),
      PREVIEW_ORIGIN
    );

    admin.postToPreview.mockClear();
    input.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).toHaveBeenCalledTimes(1);
  });

  it("tells every focus the editor makes, also in the field it focused before", async () => {
    for (let focus = 0; focus < 3; focus += 1) {
      input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      await settle();
    }

    expect(admin.postToPreview).toHaveBeenCalledTimes(3);
  });

  it("says nothing for a focus outside a field and a row", async () => {
    const outside = document.createElement("input");
    document.body.append(outside);
    outside.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();

    expect(admin.postToPreview).not.toHaveBeenCalled();
    outside.remove();
  });

  it("holds back only the focus the admin itself causes opening a field for the page", async () => {
    revealing.focusIn = "field-blocks__1__title";
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).not.toHaveBeenCalled();

    const other = document.createElement("div");
    other.id = "field-title";
    const otherInput = document.createElement("input");
    other.append(otherInput);
    document.body.append(other);
    otherInput.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).toHaveBeenCalledWith(
      expect.objectContaining({ key: "title" }),
      PREVIEW_ORIGIN
    );
    other.remove();
  });

  it("holds back the clicks that open the containers on the way, not a click after", async () => {
    revealing.containers = true;
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).not.toHaveBeenCalled();

    revealing.containers = false;
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).toHaveBeenCalledTimes(1);
  });

  it("says nothing where the option is off", async () => {
    render(false);

    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();

    expect(admin.postToPreview).not.toHaveBeenCalled();
  });
});
