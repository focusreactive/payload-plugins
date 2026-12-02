import type { MockInstance } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createOverlay } from "../../src/client/createOverlay";
import {
  DATA_VE_COLLECTION_ATTR,
  DATA_VE_DOC_ID_ATTR,
  DATA_VE_PATH_ATTR,
} from "../../src/shared/protocol";

import { click, overlayCtx } from "../support/overlay";
import { ADMIN_ORIGIN } from "../support/previewWindow";

const buildAdminEditUrl = vi.fn(({ path }: { path: string }) => `/admin/edit?path=${path}`);

const ctx = overlayCtx({ buildAdminEditUrl, mode: "hover" });

describe("click on a highlighted target", () => {
  let main: HTMLElement;
  let anchor: HTMLAnchorElement;
  let label: HTMLSpanElement;
  let anchorClick: ReturnType<typeof vi.fn>;
  let open: MockInstance<typeof window.open>;
  let dispose: () => void;

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    anchor = document.createElement("a");
    anchor.href = "#pricing";
    anchor.setAttribute(DATA_VE_PATH_ATTR, "hero.0.actions.0.label");
    anchor.setAttribute(DATA_VE_COLLECTION_ATTR, "page");
    anchor.setAttribute(DATA_VE_DOC_ID_ATTR, "1");
    label = document.createElement("span");
    label.textContent = "Start free";
    anchor.append(label);
    main.append(anchor);
    document.body.append(main);

    anchorClick = vi.fn();
    anchor.addEventListener("click", anchorClick);
    open = vi.spyOn(window, "open").mockImplementation(() => null);
    ({ dispose } = createOverlay(main, () => ctx));
  });

  afterEach(() => {
    dispose();
    open.mockRestore();
    document.getSelection()?.removeAllRanges();
  });

  it("opens the field instead of following the link", () => {
    const event = click(label);

    expect(open).toHaveBeenCalledWith(
      `${ADMIN_ORIGIN}/admin/edit?path=hero.0.actions.0.label`,
      "_blank"
    );
    expect(event.defaultPrevented).toBe(true);
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it("lets a modifier click through to the page", () => {
    const event = click(label, { metaKey: true });

    expect(open).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });

  it("lets a middle click follow the link", () => {
    const event = click(label, { button: 1 });

    expect(event.defaultPrevented).toBe(false);
  });

  it("lets a non-primary button click through to the page", () => {
    const event = click(label, { button: 1 });

    expect(open).not.toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(false);
  });

  it("lets a click that ends a text selection reach the page, without following the link", () => {
    document.getSelection()?.selectAllChildren(label);

    const event = click(label);

    expect(open).not.toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it("keeps the second click of a double-click from following the link", () => {
    click(label, { detail: 1 });
    document.getSelection()?.selectAllChildren(label);

    const secondClick = click(label, { detail: 2 });

    expect(secondClick.defaultPrevented).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it("ignores clicks outside any target", () => {
    const outside = document.createElement("p");
    main.append(outside);

    click(outside);

    expect(open).not.toHaveBeenCalled();
  });

  it("stops intercepting after dispose", () => {
    dispose();

    click(label);

    expect(open).not.toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });
});

describe("links while visual editing is on", () => {
  let main: HTMLElement;
  let plain: HTMLAnchorElement;
  let button: HTMLButtonElement;
  let overlay: ReturnType<typeof createOverlay>;
  let mode: "hover" | "off";

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    plain = document.createElement("a");
    plain.href = "#about";
    plain.textContent = "About";
    button = document.createElement("button");
    button.textContent = "Menu";
    main.append(plain, button);
    document.body.append(main);
    mode = "hover";
    overlay = createOverlay(main, () => overlayCtx({ mode }));
  });

  afterEach(() => overlay.dispose());

  it("does not navigate on a click on a link no field marks", () => {
    expect(click(plain).defaultPrevented).toBe(true);
  });

  it("still lets the page's own handlers of that link run", () => {
    const heard = vi.fn();
    plain.addEventListener("click", heard);

    click(plain);

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("does not navigate on a click the keyboard made on the link", () => {
    expect(click(plain, { detail: 0 }).defaultPrevented).toBe(true);
  });

  it("lets a modifier click on the link through", () => {
    expect(click(plain, { ctrlKey: true }).defaultPrevented).toBe(false);
  });

  it("leaves a button to the page", () => {
    expect(click(button).defaultPrevented).toBe(false);
  });

  it("lets the links work again once the mode is off", () => {
    mode = "off";
    overlay.applyMode();

    expect(click(plain).defaultPrevented).toBe(false);
  });
});
