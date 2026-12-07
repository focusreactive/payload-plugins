import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReportedSaves } from "../../src/admin/reportedSaves";

import { InlineEditReceiver } from "../../src/admin/inlineEditing/InlineEditReceiver";
import { PreviewPageBridge } from "../../src/admin/PreviewPageBridge";
import { createReportedSaves } from "../../src/admin/reportedSaves";
import { VE_DOCUMENT_NOT_SAVED_TYPE, VE_DOCUMENT_SAVED_TYPE } from "../../src/shared/protocol";

const PREVIEW_ORIGIN = "http://localhost:3333";

const SAVED_AT = 1_700_000_000_000;

const updatedAtOf = (time: number): string => new Date(time).toISOString();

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
    iframeRef: { current: frame },
    isModified: false,
    isSavingInTheBackground: false,
    lastUpdateTime: 0,
    postToPreview: postMessage,
  };
});

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({
    config: {
      blocksMap: {},
      collections: [{ slug: "page" }],
      globals: [],
      routes: { api: "/api" },
      serverURL: "https://cms.example.com",
    },
    getEntityConfig: () => ({
      fields: [{ name: "title", type: "text" }],
      slug: "page",
      versions: { drafts: { autosave: { interval: 300 } } },
    }),
  }),
  useDocumentEvents: () => ({ mostRecentUpdate: null, reportUpdate: vi.fn() }),
  useDocumentInfo: () => ({
    collectionSlug: "page",
    data: { updatedAt: updatedAtOf(admin.lastUpdateTime) },
    docPermissions: { fields: true, read: true, update: true },
    id: 7,
    lastUpdateTime: admin.lastUpdateTime,
  }),
  useForm: () => ({
    disabled: false,
    dispatchFields: vi.fn(),
    getFields: () => ({ title: { value: "Title" } }),
    setModified: vi.fn(),
  }),
  useFormBackgroundProcessing: () => admin.isSavingInTheBackground,
  useFormModified: () => admin.isModified,
  useFormProcessing: () => false,
  useLivePreviewContext: () => ({
    iframeRef: admin.iframeRef,
    isLivePreviewing: true,
    popupRef: { current: null },
    previewWindowType: "iframe",
    url: `${PREVIEW_ORIGIN}/en/home`,
  }),
  useLocale: () => ({ code: "en" }),
  useServerFunctions: () => ({ getFormState: vi.fn() }),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("an autosave of the open form", () => {
  let root: Root;
  let container: HTMLElement;

  const render = () =>
    act(() =>
      root.render(
        <>
          <PreviewPageBridge />
          <InlineEditReceiver />
        </>
      )
    );

  const autosave = ({ isSaved, staysModified }: { isSaved: boolean; staysModified: boolean }) => {
    admin.isModified = true;
    render();
    admin.isSavingInTheBackground = true;
    render();
    admin.isModified = false;
    render();
    if (isSaved) admin.lastUpdateTime = SAVED_AT + 1000;
    admin.isModified = staysModified || !isSaved;
    admin.isSavingInTheBackground = false;
    render();
  };

  const toldSaved = () =>
    admin.postToPreview.mock.calls
      .map(([message]) => message as { type: string })
      .filter(({ type }) => type === VE_DOCUMENT_SAVED_TYPE);

  const toldNotSaved = () =>
    admin.postToPreview.mock.calls
      .map(([message]) => message as { type: string })
      .filter(({ type }) => type === VE_DOCUMENT_NOT_SAVED_TYPE);

  beforeEach(() => {
    reported.saves = createReportedSaves();
    admin.lastUpdateTime = SAVED_AT;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    render();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    admin.isModified = false;
    admin.isSavingInTheBackground = false;
    vi.clearAllMocks();
  });

  it("that ends with the form still changed and nothing saved tells the page the document was not saved", () => {
    autosave({ isSaved: false, staysModified: true });

    expect(toldNotSaved()).toEqual([
      {
        collectionSlug: "page",
        docId: "7",
        kind: "collection",
        locale: "en",
        type: VE_DOCUMENT_NOT_SAVED_TYPE,
      },
    ]);
    expect(admin.postToPreview).toHaveBeenLastCalledWith(expect.anything(), PREVIEW_ORIGIN);
  });

  it("that the server refused, leaving the form unmodified for a moment and changed again, tells the page nothing was saved", () => {
    autosave({ isSaved: false, staysModified: true });

    expect(toldSaved()).toEqual([]);
  });

  it("that saved tells the page it was saved, once, and nothing of a failure", () => {
    autosave({ isSaved: true, staysModified: false });

    expect(toldSaved()).toHaveLength(1);
    expect(toldNotSaved()).toEqual([]);
  });

  it("that saved while the form was changed again tells the page it was saved, and nothing of a failure", () => {
    autosave({ isSaved: true, staysModified: true });

    expect(toldSaved()).toHaveLength(1);
    expect(toldNotSaved()).toEqual([]);
  });

  it("that had nothing to save tells the page nothing of a failure", () => {
    admin.isSavingInTheBackground = true;
    render();
    admin.isSavingInTheBackground = false;
    render();

    expect(toldNotSaved()).toEqual([]);
  });
});
