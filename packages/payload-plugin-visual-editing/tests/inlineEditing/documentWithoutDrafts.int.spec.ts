import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay, OverlayCtx } from "../../src/client/createOverlay";

import { createOverlay } from "../../src/client/createOverlay";
import { DATA_VE_EDITING_ATTR } from "../../src/client/inlineEditing/textEditing";
import {
  DATA_VE_ACTION_ATTR,
  DATA_VE_OWNER_ATTR,
  LABEL_CLASS,
} from "../../src/client/overlay/constants";
import { identityAttrsOf } from "../../src/client/withVisualEditingPath";
import {
  VE_DOCUMENTS_PATH,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_MESSAGE_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_RICH_TEXT_STATE_REQUEST_TYPE,
  VE_RICH_TEXT_VALUE_PATH,
} from "../../src/shared/protocol";

import { markedText, markedTextNode } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import { postFromAdmin, restorePreviewWindow, stubAdminWindow } from "../support/previewWindow";

const PAGE = { collectionSlug: "pages", docId: "5", kind: "collection" } as const;

const WHY_US = { collectionSlug: "global-why-us", kind: "global" } as const;

const ROW = "items.6a3aa7386309b651439921c7";

type Posted = { type: string; path?: string; body?: unknown; requestId?: string };

const withIdentity = <Element extends HTMLElement>(element: Element, path: string, key: string) => {
  for (const [name, value] of Object.entries(identityAttrsOf({ ...WHY_US, key, path }))) {
    element.setAttribute(name, value);
  }
  return element;
};

describe("a global without drafts on a page next to the admin", () => {
  let main: HTMLElement;
  let overlay: Overlay;
  let ctx: OverlayCtx;
  let cardTitle: HTMLElement;
  let cardText: HTMLElement;
  let icon: HTMLImageElement;
  const postToAdmin = vi.fn();

  const posted = () => postToAdmin.mock.calls.map(([message]) => message as Posted);

  const postedOfType = (type: string) => posted().filter((message) => message.type === type);

  const requestsFor = (path: string) =>
    postedOfType(VE_ENDPOINT_REQUEST_TYPE).filter((request) => request.path === path);

  const settle = async () => {
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(0);
  };

  const owner = () => document.querySelector(`[${DATA_VE_OWNER_ATTR}]`)?.textContent;

  const action = () => document.querySelector<HTMLElement>(`[${DATA_VE_ACTION_ATTR}]`);

  const openedFields = () => postedOfType(VE_MESSAGE_TYPE);

  const openedField = (path: string, key: string) => ({
    ...WHY_US,
    key,
    locale: "en",
    path,
    type: VE_MESSAGE_TYPE,
  });

  const renderCard = () => {
    const item = document.createElement("div");
    icon = withIdentity(document.createElement("img"), "items.0.image", `${ROW}.image`);
    const iconHolder = document.createElement("div");
    iconHolder.append(icon);
    cardTitle = document.createElement("h3");
    cardTitle.textContent = markedText("Governed and Scalable", {
      ...WHY_US,
      key: `${ROW}.title`,
      path: "items.0.title",
    });
    cardText = withIdentity(document.createElement("div"), "items.0.text", `${ROW}.text`);
    cardText.setAttribute("data-ve-live-rich-text", "");
    const line = document.createElement("p");
    line.textContent = markedTextNode("We design content models", "0.0", "k2p5se");
    cardText.append(line);
    item.append(iconHolder, cardTitle, cardText);
    main.append(item);
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
    renderCard();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve({ json: () => Promise.resolve({}), ok: true } as Response))
    );
    vi.spyOn(window, "open").mockImplementation(() => null);
    postToAdmin.mockClear();
    stubAdminWindow({ postMessage: postToAdmin });
    ctx = overlayCtx({
      inlineEditing: true,
      instantPreview: true,
      locale: "en",
      mode: "always",
      payloadApi: "https://cms.example.com/api",
      richTextEditor: () => import("../../src/rich-text"),
    });
    overlay = createOverlay(main, () => ctx);
    await settle();
    postFromAdmin({
      open: [PAGE],
      takesEdits: { ...PAGE, locale: "en" },
      type: VE_OPEN_FORMS_TYPE,
    });
    await settle();
    postFromAdmin({
      answer: {
        documents: [{ ...WHY_US, inline: "admin", label: "Global Why Us", reason: "no-drafts" }],
      },
      ok: true,
      requestId: requestsFor(VE_DOCUMENTS_PATH)[0]?.requestId,
      type: VE_ENDPOINT_ANSWER_TYPE,
    });
    await settle();
    postToAdmin.mockClear();
  });

  afterEach(() => {
    overlay.dispose();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("opens the title of a row in the admin by its path and the key of its row", async () => {
    cardTitle.dispatchEvent(new MouseEvent("mouseenter"));
    expect(owner()).toBe("Global Why Us");

    click(cardTitle);
    await settle();

    expect(cardTitle.hasAttribute("contenteditable")).toBe(false);
    expect(openedFields()).toEqual([openedField("items.0.title", `${ROW}.title`)]);
  });

  it("opens its rich text in the admin and asks for no state of it", async () => {
    cardText.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    await settle();

    click(cardText.querySelector("p") as HTMLElement);
    await settle();

    expect(cardText.style.display).not.toBe("none");
    expect(main.querySelector(`[${DATA_VE_EDITING_ATTR}]`)).toBeNull();
    expect(postedOfType(VE_RICH_TEXT_STATE_REQUEST_TYPE)).toEqual([]);
    expect(requestsFor(VE_RICH_TEXT_VALUE_PATH)).toEqual([]);
    expect(openedFields()).toEqual([openedField("items.0.text", `${ROW}.text`)]);
  });

  it("offers no Replace image for its upload, and opens the field in the admin on a click on the image and on Edit", async () => {
    icon.dispatchEvent(new MouseEvent("mouseenter"));
    expect(owner()).toBe("Global Why Us");
    expect(action()?.style.display).toBe("none");
    expect(action()?.textContent).toBe("");

    click(icon);
    await settle();
    icon.dispatchEvent(new MouseEvent("mouseenter"));
    document.querySelector<HTMLElement>(`.${LABEL_CLASS}`)?.click();
    await settle();

    expect(openedFields()).toEqual([
      openedField("items.0.image", `${ROW}.image`),
      openedField("items.0.image", `${ROW}.image`),
    ]);
  });
});
