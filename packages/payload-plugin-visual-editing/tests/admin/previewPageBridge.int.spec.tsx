import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReportedSaves } from "../../src/admin/reportedSaves";

import { useOpenDocumentForm } from "../../src/admin/inlineEditing/useOpenDocumentForm";
import { PreviewPageBridge } from "../../src/admin/PreviewPageBridge";
import { createReportedSaves } from "../../src/admin/reportedSaves";
import { VE_DOCUMENT_SAVED_TYPE, VE_DOCUMENT_WRITTEN_TYPE } from "../../src/shared/protocol";

const PREVIEW_ORIGIN = "http://localhost:3333";

type DocumentEvent = { entitySlug: string; id?: number | string; updatedAt: string };

const reported = vi.hoisted(() => ({ saves: null as ReportedSaves | null }));

vi.mock("../../src/admin/reportedSaves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/admin/reportedSaves")>();
  const savesOfTheTest = (): ReportedSaves => reported.saves ?? actual.reportedSaves;
  return {
    ...actual,
    reportedSaves: {
      isReported: (...save) => savesOfTheTest().isReported(...save),
      remember: (...save) => savesOfTheTest().remember(...save),
    } satisfies ReportedSaves,
  };
});

const admin = vi.hoisted(() => {
  const postMessage = vi.fn();
  const frame = { contentWindow: { postMessage } };
  return {
    frame,
    iframeRef: { current: frame as typeof frame | null },
    documentInfo: {
      collectionSlug: "pages" as string | undefined,
      data: { updatedAt: "2026-12-07T10:00:00.000Z" } as Record<string, unknown>,
      globalSlug: undefined as string | undefined,
      id: 7 as number | string | undefined,
      lastUpdateTime: 1000,
    },
    form: {
      addFieldRow: vi.fn(),
      disabled: false,
      dispatchFields: vi.fn(),
      getFields: () => ({}),
      moveFieldRow: vi.fn(),
      removeFieldRow: vi.fn(),
      setModified: vi.fn(),
    },
    isModified: false,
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
    getEntityConfig: () => ({
      fields: [],
      slug: "pages",
      versions: { drafts: { autosave: { interval: 300 } } },
    }),
  }),
  useDocumentEvents: () => ({
    mostRecentUpdate: admin.mostRecentUpdate,
    reportUpdate: admin.reportUpdate,
  }),
  useDocumentInfo: () => admin.documentInfo,
  useForm: () => admin.form,
  useFormBackgroundProcessing: () => false,
  useFormModified: () => admin.isModified,
  useFormProcessing: () => false,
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

let saves = 0;

const nextSavedAt = (): string => {
  saves += 1;
  return new Date(Date.UTC(2026, 11, 7, 10, 0, saves)).toISOString();
};

const save = (event: Omit<DocumentEvent, "updatedAt">, updatedAt: string = nextSavedAt()) => {
  admin.mostRecentUpdate = { ...event, updatedAt };
  render();
};

const saveTheForm = (documentInfo: Partial<typeof admin.documentInfo> = {}): string => {
  const updatedAt = nextSavedAt();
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
  reported.saves = createReportedSaves();
  saves = 0;
  admin.iframeRef.current = admin.frame;
  admin.postMessage.mockReset();
  admin.documentInfo = {
    collectionSlug: "pages",
    data: { updatedAt: "2026-12-07T10:00:00.000Z" },
    globalSlug: undefined,
    id: 7,
    lastUpdateTime: 1000,
  };
  admin.mostRecentUpdate = null;
  admin.isModified = false;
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

  it("is reported once, however often Payload reports the same update", () => {
    const savedAt = saveTheForm();
    save({ entitySlug: "pages", id: 7 }, savedAt);
    save({ entitySlug: "pages", id: 7 }, savedAt);

    expect(admin.postMessage).toHaveBeenCalledTimes(1);
  });

  it("is reported again for each later save", () => {
    saveTheForm();
    saveTheForm();

    expect(admin.postMessage.mock.calls).toEqual([
      [SAVED_PAGE, PREVIEW_ORIGIN],
      [SAVED_PAGE, PREVIEW_ORIGIN],
    ]);
  });

  it("names a global without an id", () => {
    admin.documentInfo = {
      ...admin.documentInfo,
      collectionSlug: undefined,
      globalSlug: "footer",
      id: undefined,
    };
    render();

    saveTheForm();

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

describe("a save of the open document reported both by the stored document and by Payload", () => {
  const SAVED_PAGE = {
    collectionSlug: "pages",
    docId: "7",
    kind: "collection",
    locale: "en",
    type: VE_DOCUMENT_SAVED_TYPE,
  };

  const FORMS_OF_THE_RECEIVERS = [
    "inline edits",
    "media picks",
    "media library",
    "rich text edits",
  ];

  function FormOfAReceiver() {
    useOpenDocumentForm([], () => undefined);
    return null;
  }

  type Order = "bridge first" | "forms first";

  const renderAll = (order: Order) => {
    const forms = FORMS_OF_THE_RECEIVERS.map((receiver) => <FormOfAReceiver key={receiver} />);
    const bridge = <PreviewPageBridge key="bridge" />;
    act(() => root.render(order === "bridge first" ? [bridge, ...forms] : [...forms, bridge]));
  };

  const formIs = (order: Order, isModified: boolean) => {
    admin.isModified = isModified;
    renderAll(order);
  };

  const storedDocumentAt = (order: Order, savedAt: string) => {
    admin.documentInfo = { ...admin.documentInfo, data: { updatedAt: savedAt } };
    renderAll(order);
  };

  const payloadReports = (order: Order, savedAt: string) => {
    admin.mostRecentUpdate = { entitySlug: "pages", id: 7, updatedAt: savedAt };
    renderAll(order);
  };

  const savedNews = () =>
    admin.postMessage.mock.calls.filter(
      ([message]) => (message as { type: string }).type === VE_DOCUMENT_SAVED_TYPE
    );

  describe.each<Order>(["bridge first", "forms first"])("with the bridge rendered %s", (order) => {
    beforeEach(() => {
      renderAll(order);
      formIs(order, true);
    });

    it.each([
      ["the stored document, then Payload", [storedDocumentAt, payloadReports]],
      ["Payload, then the stored document", [payloadReports, storedDocumentAt]],
    ])("is told once when %s report it", (_order, reportsOfTheSave) => {
      const savedAt = nextSavedAt();
      formIs(order, false);
      for (const report of reportsOfTheSave) report(order, savedAt);

      expect(savedNews()).toEqual([[SAVED_PAGE, PREVIEW_ORIGIN]]);
    });

    it("is told once when the saved document is in before the form is unmodified", () => {
      const savedAt = nextSavedAt();
      storedDocumentAt(order, savedAt);
      formIs(order, false);
      payloadReports(order, savedAt);

      expect(savedNews()).toEqual([[SAVED_PAGE, PREVIEW_ORIGIN]]);
    });

    it.each([
      ["the stored document", [storedDocumentAt]],
      ["Payload's report of the update", [payloadReports]],
      ["both", [storedDocumentAt, payloadReports]],
    ])(
      "does not swallow a later save on the server, such as an undone removal, told by %s",
      (_source, reportsOfTheServerSave) => {
        const savedAt = nextSavedAt();
        storedDocumentAt(order, savedAt);
        formIs(order, false);
        payloadReports(order, savedAt);

        const savedOnTheServerAt = nextSavedAt();
        for (const report of reportsOfTheServerSave) report(order, savedOnTheServerAt);

        expect(savedNews()).toEqual([
          [SAVED_PAGE, PREVIEW_ORIGIN],
          [SAVED_PAGE, PREVIEW_ORIGIN],
        ]);
      }
    );

    it("is told twice for two saves in a row", () => {
      storedDocumentAt(order, nextSavedAt());
      formIs(order, false);
      formIs(order, true);
      formIs(order, false);
      storedDocumentAt(order, nextSavedAt());

      expect(savedNews()).toHaveLength(2);
    });

    it("is not told when the form goes unmodified and back with nothing saved, as a failed autosave leaves it", () => {
      formIs(order, false);
      formIs(order, true);

      expect(savedNews()).toEqual([]);
    });
  });

  it("is told by the later report when the page could not be told of it at first", () => {
    admin.iframeRef.current = null;
    const savedAt = saveTheForm();
    admin.iframeRef.current = admin.frame;

    save({ entitySlug: "pages", id: 7 }, savedAt);

    expect(savedNews()).toEqual([[SAVED_PAGE, PREVIEW_ORIGIN]]);
  });
});

describe("another document opened in the same admin view", () => {
  it("is not reported as saved for the time it was stored at before", () => {
    admin.documentInfo = { ...admin.documentInfo, data: { updatedAt: nextSavedAt() }, id: 8 };
    render();

    expect(admin.postMessage).not.toHaveBeenCalled();
  });

  it("is reported when it is saved after", () => {
    admin.documentInfo = { ...admin.documentInfo, data: { updatedAt: nextSavedAt() }, id: 8 };
    render();

    saveTheForm();

    expect(admin.postMessage.mock.calls[0]?.[0]).toMatchObject({
      collectionSlug: "pages",
      docId: "8",
    });
  });
});

describe("a document the preview page wrote through the admin", () => {
  const HEADER = { collectionSlug: "header", docId: "3", kind: "collection", locale: "en" };

  const written = (data: object, source: unknown = admin.frame.contentWindow) =>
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

    expect(fetchDocument).toHaveBeenCalledWith("/api/header/3?depth=0&draft=true&locale=en", {
      credentials: "include",
    });
    expect(admin.reportUpdate).toHaveBeenCalledWith({
      doc,
      entitySlug: "header",
      id: "3",
      operation: "update",
      updatedAt: doc.updatedAt,
    });
  });

  it("is read through the API of the admin itself, even when the server URL names another origin", async () => {
    const fetchDocument = fetchOf({ id: 3, updatedAt: "2026-11-29T10:00:00.000Z" });

    await written({ ...HEADER, type: VE_DOCUMENT_WRITTEN_TYPE });

    const [[url]] = fetchDocument.mock.calls as unknown as [[string]];
    expect(new URL(url, window.location.href).origin).toBe(window.location.origin);
  });

  it("reads a global by its slug", async () => {
    const fetchDocument = fetchOf({ updatedAt: "2026-11-29T10:00:00.000Z" });

    await written({ collectionSlug: "footer", kind: "global", type: VE_DOCUMENT_WRITTEN_TYPE });

    expect(fetchDocument).toHaveBeenCalledWith("/api/globals/footer?depth=0&draft=true", {
      credentials: "include",
    });
    expect(admin.reportUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ entitySlug: "footer", operation: "update" })
    );
  });

  it("is reported to Payload without the document when the editor may not read it", async () => {
    fetchOf({ errors: [] }, false);

    await written({ ...HEADER, type: VE_DOCUMENT_WRITTEN_TYPE });

    expect(admin.reportUpdate).toHaveBeenCalledWith({
      entitySlug: "header",
      id: "3",
      operation: "update",
      updatedAt: expect.any(String),
    });
  });

  it("is reported to Payload without the document when the admin cannot reach its API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch")))
    );

    await written({ collectionSlug: "footer", kind: "global", type: VE_DOCUMENT_WRITTEN_TYPE });

    expect(admin.reportUpdate).toHaveBeenCalledWith({
      entitySlug: "footer",
      operation: "update",
      updatedAt: expect.any(String),
    });
  });

  it("is told to the page once Payload reports it, read or not", async () => {
    fetchOf({ errors: [] }, false);
    await written({ ...HEADER, type: VE_DOCUMENT_WRITTEN_TYPE });

    const [[event]] = admin.reportUpdate.mock.calls as [[DocumentEvent]];
    save({ entitySlug: event.entitySlug, id: event.id }, event.updatedAt);

    expect(admin.postMessage.mock.calls[0]?.[0]).toMatchObject({
      collectionSlug: "header",
      docId: "3",
      type: VE_DOCUMENT_SAVED_TYPE,
    });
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
