import type { Mock } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OPENER_ASKED_EVERY_MS } from "../../src/client/inlineEditing/adminForms";
import { STORAGE_KEY } from "../../src/client/visualEditingMode";
import { mountVisualEditing } from "../../src/dom";
import { VE_OPEN_FORMS_REQUEST_TYPE, VE_OPEN_FORMS_TYPE } from "../../src/shared/protocol";
import { markedText } from "../support/markedData";
import {
  ADMIN_ORIGIN,
  postFromAdmin,
  restorePreviewWindow,
  stubAdminWindow,
  stubOpenerWindow,
} from "../support/previewWindow";

const PAGE = { collectionSlug: "page", docId: "1", kind: "collection" } as const;
const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;

describe("a page framed by the admin on another origin", () => {
  let fetchApi: Mock;
  let mounted: ReturnType<typeof mountVisualEditing> | null;
  const parent = { postMessage: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    mounted = null;
    parent.postMessage.mockClear();
    stubAdminWindow(parent);
    fetchApi = vi.fn(() => Promise.reject(new Error("blocked")));
    vi.stubGlobal("fetch", fetchApi);
    localStorage.setItem(STORAGE_KEY, "hover");
    const main = document.createElement("main");
    for (const [id, text] of [
      [PAGE, "Title"],
      [HEADER, "Docs"],
    ] as const) {
      const element = document.createElement("p");
      element.textContent = markedText(text, { ...id, path: "title" });
      main.append(element);
    }
    document.body.append(main);
  });

  afterEach(() => {
    mounted?.destroy();
    document.body.innerHTML = "";
    document.head.innerHTML = "";
    localStorage.clear();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("never calls the API of Payload itself, with or without an open-forms report", async () => {
    mounted = mountVisualEditing({
      adminOrigin: ADMIN_ORIGIN,
      framedOnly: true,
      inlineEditing: true,
      locale: "en",
    });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(5000);
    postFromAdmin(
      { open: [PAGE], takesEdits: { ...PAGE, locale: "en" }, type: VE_OPEN_FORMS_TYPE },
      { source: parent }
    );
    await vi.advanceTimersByTimeAsync(5000);

    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("asks a pop-up's admin again until it tells its forms, so a late admin is not bypassed", async () => {
    restorePreviewWindow();
    stubOpenerWindow(parent);
    mounted = mountVisualEditing({
      adminOrigin: ADMIN_ORIGIN,
      framedOnly: true,
      inlineEditing: true,
      locale: "en",
    });
    await vi.advanceTimersByTimeAsync(900);
    const requests = () =>
      parent.postMessage.mock.calls.filter(
        ([message]) => (message as { type: string }).type === VE_OPEN_FORMS_REQUEST_TYPE
      ).length;

    expect(requests()).toBeGreaterThan(1);

    postFromAdmin(
      { open: [PAGE], takesEdits: { ...PAGE, locale: "en" }, type: VE_OPEN_FORMS_TYPE },
      { source: parent }
    );
    const asked = requests();
    await vi.advanceTimersByTimeAsync(OPENER_ASKED_EVERY_MS - 100);

    expect(requests()).toBe(asked);
    expect(fetchApi).not.toHaveBeenCalled();
  });
});
