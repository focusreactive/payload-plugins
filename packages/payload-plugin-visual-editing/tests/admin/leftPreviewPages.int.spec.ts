import { describe, expect, it, vi } from "vitest";

import type { PreviewPage } from "../../src/admin/previewPages";

import { createLeftPreviewPages, ROW_CAPABILITIES } from "../../src/admin/leftPreviewPages";
import {
  VE_ADMIN_UNLOADED_TYPE,
  VE_DOCUMENT_SAVED_TYPE,
  VE_DOCUMENT_WRITTEN_TYPE,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_ROW_OPERATION_PATH,
} from "../../src/shared/protocol";

const ORIGIN = "https://site.test";

const HEADER = { collectionSlug: "header", docId: "1", kind: "collection" } as const;

const popUp = () => ({ closed: false, postMessage: vi.fn() });

const pageIn = (shown: ReturnType<typeof popUp> | null): PreviewPage => ({
  getWindow: () => shown as unknown as Window | null,
  origin: ORIGIN,
});

const fromThePage = (shown: ReturnType<typeof popUp>, data: unknown, origin = ORIGIN) =>
  new MessageEvent("message", { data, origin, source: shown as unknown as Window });

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const leftPagesWith = (fetchOf = vi.fn()) =>
  createLeftPreviewPages({
    apiUrl: () => "https://cms.test/api",
    fetchOf,
    openDocuments: () => [HEADER],
    supports: ROW_CAPABILITIES,
  });

const openFormsTold = {
  open: [HEADER],
  supports: [...ROW_CAPABILITIES],
  takesEdits: null,
  type: VE_OPEN_FORMS_TYPE,
};

describe("a preview page the admin left while its window stays open", () => {
  it("is told at once that no form takes its edits any more, so it saves through the endpoints without waiting", () => {
    const shown = popUp();

    leftPagesWith().leave(pageIn(shown));

    expect(shown.postMessage).toHaveBeenCalledWith(openFormsTold, ORIGIN);
  });

  it("is answered when it asks for the open forms again", () => {
    const shown = popUp();
    const pages = leftPagesWith();
    pages.leave(pageIn(shown));
    shown.postMessage.mockClear();

    expect(pages.hear(fromThePage(shown, { type: VE_OPEN_FORMS_REQUEST_TYPE }))).toBe(true);
    expect(shown.postMessage).toHaveBeenCalledWith(openFormsTold, ORIGIN);
  });

  it("has its endpoint requests sent on by the admin and answered", async () => {
    const shown = popUp();
    const fetchOf = vi.fn(() => Promise.resolve(Response.json({ ok: true })));
    const pages = leftPagesWith(fetchOf);
    pages.leave(pageIn(shown));

    pages.hear(
      fromThePage(shown, {
        body: { ...HEADER, path: "items" },
        path: VE_ROW_OPERATION_PATH,
        requestId: "r-1",
        type: VE_ENDPOINT_REQUEST_TYPE,
      })
    );
    await settle();

    expect(fetchOf).toHaveBeenCalledWith(
      `https://cms.test/api${VE_ROW_OPERATION_PATH}`,
      expect.objectContaining({ method: "POST" })
    );
    expect(shown.postMessage).toHaveBeenLastCalledWith(
      { answer: { ok: true }, ok: true, requestId: "r-1", type: VE_ENDPOINT_ANSWER_TYPE },
      ORIGIN
    );
  });

  it("is told a document it wrote is saved, so it shows the saved page", () => {
    const shown = popUp();
    const pages = leftPagesWith();
    pages.leave(pageIn(shown));

    pages.hear(fromThePage(shown, { ...HEADER, locale: "en", type: VE_DOCUMENT_WRITTEN_TYPE }));

    expect(shown.postMessage).toHaveBeenLastCalledWith(
      { ...HEADER, locale: "en", type: VE_DOCUMENT_SAVED_TYPE },
      ORIGIN
    );
  });

  it("is left to the form again once a document view shows it again", () => {
    const shown = popUp();
    const pages = leftPagesWith();
    pages.leave(pageIn(shown));
    pages.return(pageIn(shown));

    expect(pages.hear(fromThePage(shown, { type: VE_OPEN_FORMS_REQUEST_TYPE }))).toBe(false);
  });

  it("is told again of the open forms whenever they change", () => {
    const shown = popUp();
    let open: { collectionSlug: string; docId: string; kind: "collection" }[] = [HEADER];
    const pages = createLeftPreviewPages({
      apiUrl: () => "https://cms.test/api",
      openDocuments: () => open,
      supports: ROW_CAPABILITIES,
    });
    pages.leave(pageIn(shown));

    open = [];
    pages.tellOpenForms();

    expect(shown.postMessage).toHaveBeenLastCalledWith({ ...openFormsTold, open: [] }, ORIGIN);
  });

  it("is told what the admin tells every page it left, and a closed one is not", () => {
    const shown = popUp();
    const closed = popUp();
    const pages = leftPagesWith();
    pages.leave(pageIn(shown));
    pages.leave(pageIn(closed));
    closed.closed = true;
    closed.postMessage.mockClear();

    pages.tell({ type: VE_ADMIN_UNLOADED_TYPE });

    expect(shown.postMessage).toHaveBeenLastCalledWith({ type: VE_ADMIN_UNLOADED_TYPE }, ORIGIN);
    expect(closed.postMessage).not.toHaveBeenCalled();
  });

  it("hears nothing from another origin, nor from a closed window, nor keeps a page with no window", () => {
    const shown = popUp();
    const pages = leftPagesWith();
    pages.leave(pageIn(null));
    pages.leave(pageIn(shown));

    expect(
      pages.hear(fromThePage(shown, { type: VE_OPEN_FORMS_REQUEST_TYPE }, "https://evil.test"))
    ).toBe(false);
    shown.closed = true;
    expect(pages.hear(fromThePage(shown, { type: VE_OPEN_FORMS_REQUEST_TYPE }))).toBe(false);
  });
});
