import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay } from "../../src/client/createOverlay";

import { createOverlay } from "../../src/client/createOverlay";
import { DATA_VE_FRAME_ATTR, DATA_VE_TARGET_ATTR } from "../../src/client/overlay/constants";
import {
  VE_DOCUMENTS_PATH,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_MESSAGE_TYPE,
  VE_OPEN_FORMS_TYPE,
} from "../../src/shared/protocol";

import { markedText } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import { postFromAdmin, restorePreviewWindow, stubAdminWindow } from "../support/previewWindow";

const OPEN_PAGE = { collectionSlug: "pages", docId: "5", kind: "collection" } as const;

const FOREIGN_PAGE = { collectionSlug: "pages", docId: "9", kind: "collection" } as const;

type Posted = { type: string; path?: string; requestId?: string };

describe("a document the editor may not update, on a page next to the admin", () => {
  let main: HTMLElement;
  let overlay: Overlay;
  let ownTitle: HTMLElement;
  let foreignTitle: HTMLElement;
  const postToAdmin = vi.fn();

  const posted = () => postToAdmin.mock.calls.map(([message]) => message as Posted);

  const settle = () => vi.advanceTimersByTimeAsync(0);

  const heading = (text: string, document_: typeof OPEN_PAGE | typeof FOREIGN_PAGE) => {
    const element = document.createElement("h2");
    element.textContent = markedText(text, { ...document_, path: "title" });
    main.append(element);
    return element;
  };

  const answerDocuments = async () => {
    const request = posted().find(
      (message) => message.type === VE_ENDPOINT_REQUEST_TYPE && message.path === VE_DOCUMENTS_PATH
    );
    postFromAdmin({
      answer: {
        documents: [
          { ...OPEN_PAGE, inline: "inline", label: "Pages" },
          { ...FOREIGN_PAGE, inline: "admin", label: "Pages", reason: "read-only" },
        ],
      },
      ok: true,
      requestId: request?.requestId,
      type: VE_ENDPOINT_ANSWER_TYPE,
    });
    await settle();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
    ownTitle = heading("Own page", OPEN_PAGE);
    foreignTitle = heading("Someone else's page", FOREIGN_PAGE);
    postToAdmin.mockClear();
    stubAdminWindow({ postMessage: postToAdmin });
    const ctx = overlayCtx({ inlineEditing: true, locale: "en", mode: "always" });
    overlay = createOverlay(main, () => ctx);
    await settle();
    postFromAdmin({
      open: [OPEN_PAGE],
      takesEdits: { ...OPEN_PAGE, locale: "en" },
      type: VE_OPEN_FORMS_TYPE,
    });
    await settle();
  });

  afterEach(() => {
    overlay.dispose();
    restorePreviewWindow();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("is framed as any other until the server says the editor may not update it", () => {
    expect(foreignTitle.hasAttribute(DATA_VE_TARGET_ATTR)).toBe(true);
  });

  it("loses its frame and its click once the server says so, and the editable document keeps them", async () => {
    await answerDocuments();
    postToAdmin.mockClear();

    expect(foreignTitle.hasAttribute(DATA_VE_TARGET_ATTR)).toBe(false);
    expect(ownTitle.hasAttribute(DATA_VE_TARGET_ATTR)).toBe(true);
    expect(document.querySelectorAll(`[${DATA_VE_FRAME_ATTR}]`)).toHaveLength(1);

    const event = click(foreignTitle);
    await settle();

    expect(event.defaultPrevented).toBe(false);
    expect(posted().filter((message) => message.type === VE_MESSAGE_TYPE)).toEqual([]);
  });

  it("gets no target for a field of it the page renders later", async () => {
    await answerDocuments();

    const later = heading("Another field of someone else's page", FOREIGN_PAGE);
    await settle();

    expect(later.hasAttribute(DATA_VE_TARGET_ATTR)).toBe(false);
  });
});
