import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PreviewPageBridge } from "../../src/admin/PreviewPageBridge";
import { savesToldByTheForm } from "../../src/admin/savesToldByTheForm";
import { documentAddressOf } from "../../src/shared/veDocument";
import { VE_DOCUMENT_SAVED_TYPE, VE_DOCUMENT_WRITTEN_TYPE } from "../../src/shared/protocol";

const PREVIEW_ORIGIN = "http://localhost:3333";

type DocumentEvent = { entitySlug: string; id?: number | string; updatedAt: string };

const admin = vi.hoisted(() => {
  const postMessage = vi.fn();
  return {
    iframeRef: { current: { contentWindow: { postMessage } } },
    documentInfo: {
      collectionSlug: "pages" as string | undefined,
      data: { updatedAt: "2026-12-07T10:00:00.000Z" } as Record<string, unknown>,
      globalSlug: undefined as string | undefined,
      id: 7 as number | string | undefined,
      lastUpdateTime: 1000,
    },
    locale: "en" as string | undefined,
    mostRecentUpdate: null as DocumentEvent | null,
    postMessage,
    reportUpdate: vi.fn(),
  };
});

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({
    config: {
      collections: [{ slug: "header" }, { slug: "pages" }],
      globals: [{ slug: "footer" }],
      routes: { api: "/api" },
      serverURL: "https://cms.example.com",
    },
  }),
  useDocumentEvents: () => ({
    mostRecentUpdate: admin.mostRecentUpdate,
    reportUpdate: admin.reportUpdate,
  }),
  useDocumentInfo: () => admin.documentInfo,
  useLivePreviewContext: () => ({
    iframeRef: admin.iframeRef,
    isLivePreviewing: true,
    popupRef: { current: null },
    previewWindowType: "iframe",
    url: `${PREVIEW_ORIGIN}/en/home`,
  }),
  useLocale: () => ({ code: admin.locale }),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root;

const render = () => act(() => root.render(<PreviewPageBridge />));

const save = (
  event: Omit<DocumentEvent, "updatedAt">,
  updatedAt: string = new Date().toISOString()
) => {
  admin.mostRecentUpdate = { ...event, updatedAt };
  render();
};

let saves = 0;

const saveTheForm = (documentInfo: Partial<typeof admin.documentInfo> = {}): string => {
  saves += 1;
  const updatedAt = new Date(Date.UTC(2026, 11, 7, 10, 0, saves)).toISOString();
  admin.documentInfo = {
    ...admin.documentInfo,
    ...documentInfo,
    data: { updatedAt },
    lastUpdateTime: admin.documentInfo.lastUpdateTime + 1,
  };
  render();
  return updatedAt;
};

beforeEach(() => {
  admin.postMessage.mockReset();
  admin.documentInfo = {
    collectionSlug: "pages",
    data: { updatedAt: "2026-12-07T10:00:00.000Z" },
    globalSlug: undefined,
    id: 7,
    lastUpdateTime: 1000,
  };
  admin.mostRecentUpdate = null;
  admin.locale = "en";
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  render();
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  admin.reportUpdate.mockReset();
  vi.unstubAllGlobals();
});

describe("the save the admin reports to the preview page", () => {
  it("names the collection document that was saved and the locale of the admin", () => {
    save({ entitySlug: "pages", id: 7 });

    expect(admin.postMessage.mock.calls).toEqual([
      [
        {
          collectionSlug: "pages",
          docId: "7",
          kind: "collection",
          locale: "en",
          type: VE_DOCUMENT_SAVED_TYPE,
        },
        PREVIEW_ORIGIN,
      ],
    ]);
  });

  it("names a global, which is saved without an id", () => {
    save({ entitySlug: "header" });

    expect(admin.postMessage.mock.calls[0]?.[0]).toEqual({
      collectionSlug: "header",
      kind: "global",
      locale: "en",
      type: VE_DOCUMENT_SAVED_TYPE,
    });
  });

  it("names the document saved in a drawer, not the one the form is open on", () => {
    save({ entitySlug: "media", id: "9" });

    expect(admin.postMessage.mock.calls[0]?.[0]).toMatchObject({
      collectionSlug: "media",
      docId: "9",
    });
  });

  it("names no locale in a project without localization", () => {
    admin.locale = undefined;
    render();

    save({ entitySlug: "pages", id: 7 });

    expect(admin.postMessage.mock.calls[0]?.[0]).toEqual({
      collectionSlug: "pages",
      docId: "7",
      kind: "collection",
      type: VE_DOCUMENT_SAVED_TYPE,
    });
  });

  it("reports a save once, however often the admin renders", () => {
    save({ entitySlug: "pages", id: 7 });
    render();

    expect(admin.postMessage).toHaveBeenCalledTimes(1);
  });
});

describe("a save of the document of the form", () => {
  const SAVED_PAGE = {
    collectionSlug: "pages",
    docId: "7",
    kind: "collection",
    locale: "en",
    type: VE_DOCUMENT_SAVED_TYPE,
  };

  it("is reported as soon as the save is in, before Payload reports the update", () => {
    saveTheForm();

    expect(admin.postMessage.mock.calls).toEqual([[SAVED_PAGE, PREVIEW_ORIGIN]]);
  });

  it("is reported once, when Payload reports the same update after it", () => {
    const savedAt = saveTheForm();
    save({ entitySlug: "pages", id: 7 }, savedAt);

    expect(admin.postMessage).toHaveBeenCalledTimes(1);
  });

  it("does not hold back a later update of the document when Payload never reported the save", () => {
    saveTheForm();
    save({ entitySlug: "pages", id: 7 });

    expect(admin.postMessage).toHaveBeenCalledTimes(2);
  });

  it("does not hold back the report of another document saved after it", () => {
    saveTheForm();
    save({ entitySlug: "header", id: 3 });

    expect(admin.postMessage.mock.calls[1]?.[0]).toMatchObject({
      collectionSlug: "header",
      docId: "3",
    });
  });

  it("holds back only one report of Payload for each save", () => {
    const savedAt = saveTheForm();
    save({ entitySlug: "pages", id: 7 }, savedAt);
    save({ entitySlug: "pages", id: 7 }, savedAt);

    expect(admin.postMessage).toHaveBeenCalledTimes(2);
  });

  it("is not reported again when the form of an autosaved document already told the page, nor is Payload's report of it", () => {
    savesToldByTheForm.remember(
      documentAddressOf({ collectionSlug: "pages", docId: "7", kind: "collection" })
    );
    const savedAt = saveTheForm();
    save({ entitySlug: "pages", id: 7 }, savedAt);
    saveTheForm();

    expect(admin.postMessage.mock.calls).toEqual([[SAVED_PAGE, PREVIEW_ORIGIN]]);
  });

  it("names a global without an id", () => {
    saveTheForm({ collectionSlug: undefined, globalSlug: "footer", id: undefined });

    expect(admin.postMessage.mock.calls[0]?.[0]).toEqual({
      collectionSlug: "footer",
      kind: "global",
      locale: "en",
      type: VE_DOCUMENT_SAVED_TYPE,
    });
  });

  it("is not reported for a document that has no id yet", () => {
    saveTheForm({ id: undefined });

    expect(admin.postMessage).not.toHaveBeenCalled();
  });

  it("is not reported when only the time of the last edit changes, as the lock of the document refreshes it", () => {
    admin.documentInfo = { ...admin.documentInfo, lastUpdateTime: 5000 };
    render();

    expect(admin.postMessage).not.toHaveBeenCalled();
  });

  it("is not reported when the admin only renders again", () => {
    render();

    expect(admin.postMessage).not.toHaveBeenCalled();
  });
});

describe("a document the preview page wrote through the admin", () => {
  const HEADER = { collectionSlug: "header", docId: "3", kind: "collection", locale: "en" };

  const written = (data: object, source: unknown = admin.iframeRef.current.contentWindow) =>
    act(async () => {
      const message = new MessageEvent("message", { data, origin: PREVIEW_ORIGIN });
      Object.defineProperty(message, "source", { value: source });
      window.dispatchEvent(message);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

  const fetchOf = (doc: unknown, ok = true) => {
    const fetchDocument = vi.fn(() =>
      Promise.resolve({ json: () => Promise.resolve(doc), ok } as Response)
    );
    vi.stubGlobal("fetch", fetchDocument);
    return fetchDocument;
  };

  it("is read as its draft and reported to Payload as an update, as a save in a drawer is", async () => {
    const doc = { id: 3, label: "Guides", updatedAt: "2026-11-29T10:00:00.000Z" };
    const fetchDocument = fetchOf(doc);

    await written({ ...HEADER, type: VE_DOCUMENT_WRITTEN_TYPE });

    expect(fetchDocument).toHaveBeenCalledWith(
      "https://cms.example.com/api/header/3?depth=0&draft=true&locale=en",
      { credentials: "include" }
    );
    expect(admin.reportUpdate).toHaveBeenCalledWith({
      doc,
      entitySlug: "header",
      id: "3",
      operation: "update",
      updatedAt: doc.updatedAt,
    });
  });

  it("reads a global by its slug", async () => {
    const fetchDocument = fetchOf({ updatedAt: "2026-11-29T10:00:00.000Z" });

    await written({ collectionSlug: "footer", kind: "global", type: VE_DOCUMENT_WRITTEN_TYPE });

    expect(fetchDocument).toHaveBeenCalledWith(
      "https://cms.example.com/api/globals/footer?depth=0&draft=true",
      { credentials: "include" }
    );
    expect(admin.reportUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ entitySlug: "footer", operation: "update" })
    );
  });

  it("is not reported when the editor may not read it", async () => {
    fetchOf({ errors: [] }, false);

    await written({ ...HEADER, type: VE_DOCUMENT_WRITTEN_TYPE });

    expect(admin.reportUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ["a collection the admin does not have", { ...HEADER, collectionSlug: ".." }],
    ["an id that is a path segment of its own", { ...HEADER, docId: ".." }],
    ["a global the admin does not have", { collectionSlug: "..", kind: "global" }],
    ["a collection named as a global", { collectionSlug: "header", kind: "global" }],
  ])("is not read for %s", async (_case, document) => {
    const fetchDocument = fetchOf({ id: 3 });

    await written({ ...document, type: VE_DOCUMENT_WRITTEN_TYPE });

    expect(fetchDocument).not.toHaveBeenCalled();
    expect(admin.reportUpdate).not.toHaveBeenCalled();
  });

  it("is taken only from the preview window", async () => {
    const fetchDocument = fetchOf({ id: 3 });

    await written({ ...HEADER, type: VE_DOCUMENT_WRITTEN_TYPE }, {});

    expect(fetchDocument).not.toHaveBeenCalled();
  });
});
