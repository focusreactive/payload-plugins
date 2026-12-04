import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormFocusSync } from "../../src/admin/FormFocusSync";
import { focusedTargetOf } from "../../src/admin/focusedBlock";

const PREVIEW_ORIGIN = "https://site.example";

const rows = (ids: string[]) => ({ rows: ids.map((id) => ({ id })) });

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

const drawer = vi.hoisted(() => ({ slug: undefined as string | undefined }));

vi.mock("@payloadcms/ui", () => ({
  useDocumentDrawerContext: () => ({ drawerSlug: drawer.slug }),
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

  describe("on the DOM of a real form, with Payload's scroll containers between the rows", () => {
    const REAL_FORM = {
      blocks: rows(["b0", "b1", "b2", "b3", "b4", "b5", "b6", "b7"]),
      "blocks.1.projects": rows(["p0", "p1"]),
      "blocks.1.projects.0.details": rows(["d0"]),
      "blocks.5.cards": rows(["c0", "c1"]),
      "blocks.0.title": rows([]),
      "blocks.0.eyebrow": { value: "E" },
      "blocks.1.title": { value: "T" },
    };

    const dom = () => {
      form.innerHTML = `
        <div id="field-blocks">
          <div id="blocks-row-0"><div id="blocks-0-title-row-0"></div><div id="scroll-_r_q_-row-0"></div><div id="blocks-0-title-row-1"></div><div id="scroll-_r_q_-row-1"></div>
            <div id="field-blocks__0__eyebrow"><input id="e0"></div></div>
          <div id="blocks-row-1"><div id="blocks-1-projects-row-0"><div id="scroll-_r_u_-row-0"></div><div id="blocks-1-projects-0-details-row-0"></div></div>
            <div id="field-blocks__1__title"><input id="t1"></div></div>
          <div id="blocks-row-3"><div id="scroll-_r_1r_-row-2"></div><div id="field-blocks__3__featuresLabel"><input id="f3"></div></div>
          <div id="blocks-row-5"><div id="blocks-5-cards-row-0"></div></div>
          <div id="blocks-row-7"><div id="scroll-_r_9_-row-0"></div><div id="field-blocks__7__title"><input id="t7"></div></div>
        </div>`;
      return (id: string) => form.querySelector(`#${id}`) as Element;
    };

    it("resolves a field of a row the form state holds no field entry of, to its own block", () => {
      const at = dom();

      expect(focusedTargetOf(at("f3"), REAL_FORM)).toEqual({
        key: "blocks.b3.featuresLabel",
        scope: "field",
      });
      expect(focusedTargetOf(at("t7"), REAL_FORM)).toEqual({
        key: "blocks.b7.title",
        scope: "field",
      });
    });

    it("resolves the fields the form state holds, and ignores the scroll containers", () => {
      const at = dom();

      expect(focusedTargetOf(at("e0"), REAL_FORM)).toEqual({
        key: "blocks.b0.eyebrow",
        scope: "field",
      });
      expect(focusedTargetOf(at("t1"), REAL_FORM)).toEqual({
        key: "blocks.b1.title",
        scope: "field",
      });
      expect(focusedTargetOf(at("scroll-_r_1r_-row-2"), REAL_FORM)).toEqual({
        key: "blocks.b3",
        scope: "row",
      });
      expect(focusedTargetOf(at("scroll-_r_9_-row-0"), REAL_FORM)).toEqual({
        key: "blocks.b7",
        scope: "row",
      });
    });

    it("falls to the nearest row it can name, never to the row of another block", () => {
      const at = dom();
      const withoutRows = { ...REAL_FORM, blocks: rows(["b0", "b1", "b2", "b3"]) };

      expect(focusedTargetOf(at("t7"), withoutRows)).toBeNull();
      expect(focusedTargetOf(inside(["field-blocks__3__cards__9__text"]), withoutRows)).toEqual({
        key: "blocks.b3",
        scope: "row",
      });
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
    drawer.slug = undefined;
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

  it("ignores a focus or click inside the drawer of another document", async () => {
    const holder = document.createElement("div");
    holder.innerHTML = `<div class="drawer doc-drawer"><div id="field-title"><input></div></div>`;
    document.body.append(holder);
    const inner = holder.querySelector("input") as HTMLInputElement;
    inner.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    inner.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    holder.remove();

    expect(admin.postToPreview).not.toHaveBeenCalled();
  });

  it("ignores a field of a drawer that holds its own form, even when the open document has a field of that name", async () => {
    const holder = document.createElement("div");
    holder.innerHTML = `<div class="drawer lexical-link-drawer" role="dialog"><form><div id="field-url"><input></div></form></div>`;
    document.body.append(holder);
    const inner = holder.querySelector("input") as HTMLInputElement;
    inner.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    inner.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    holder.remove();

    expect(admin.postToPreview).not.toHaveBeenCalled();
  });

  it("tells a field in a drawer of the same document, with the ids of its rows", async () => {
    const holder = document.createElement("div");
    holder.innerHTML = `<div class="drawer stacked-editing__drawer" role="dialog"><div id="field-blocks__1__cards__1__description"><input></div></div>`;
    document.body.append(holder);
    const inner = holder.querySelector("input") as HTMLInputElement;
    inner.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    holder.remove();

    expect(admin.postToPreview).toHaveBeenCalledTimes(1);
    expect(admin.postToPreview).toHaveBeenCalledWith(
      expect.objectContaining({ key: "blocks.bbb.cards.c2.description", scope: "field" }),
      PREVIEW_ORIGIN
    );
  });

  it("says nothing from the form of a drawer, whose document is not the one previewed", async () => {
    drawer.slug = "drawer-1";
    render();

    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();

    expect(admin.postToPreview).not.toHaveBeenCalled();
  });

  it("does not post again for a click in the field it just told, but does for a new focus", async () => {
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    input.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).toHaveBeenCalledTimes(1);

    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).toHaveBeenCalledTimes(2);

    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(admin.postToPreview).toHaveBeenCalledTimes(3);
  });
});
