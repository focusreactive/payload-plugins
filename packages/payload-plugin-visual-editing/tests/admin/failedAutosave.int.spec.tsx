import type { FormState } from "payload";
import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PayloadForm } from "../support/payloadForm";

import { InlineEditReceiver } from "../../src/admin/inlineEditing/InlineEditReceiver";
import {
  VE_DOCUMENT_NOT_SAVED_TYPE,
  VE_ROW_OPERATION_ANSWER_TYPE,
  VE_ROW_OPERATION_TYPE,
} from "../../src/shared/protocol";
import { payloadFormOf } from "../support/payloadForm";

const PREVIEW_ORIGIN = "http://localhost:3333";

const SAVED_AT = 1_700_000_000_000;

const STORED: FormState = {
  headline: { value: "Stored headline" },
  layout: {
    rows: [
      { blockType: "hero", id: "hero" },
      { blockType: "hero", id: "grid" },
      { blockType: "hero", id: "cta" },
    ],
    value: 3,
  },
  "layout.0.id": { value: "hero" },
  "layout.0.hidden": { value: false },
  "layout.0.title": { value: "Hero" },
  "layout.1.id": { value: "grid" },
  "layout.1.hidden": { value: false },
  "layout.1.title": { value: "Grid" },
  "layout.2.id": { value: "cta" },
  "layout.2.hidden": { value: false },
  "layout.2.title": { value: "Buy" },
};

const LAYOUT = {
  collectionSlug: "pages",
  docId: "7",
  kind: "collection",
  locale: "en",
  path: "layout",
};

const admin = vi.hoisted(() => {
  const postMessage = vi.fn();
  const frame = { contentWindow: { postMessage } };
  return {
    form: null as PayloadForm | null,
    frame,
    iframeRef: { current: frame },
    isModified: false,
    isSavingInTheBackground: false,
    lastUpdateTime: 0,
    postToPreview: postMessage,
  };
});

const theForm = (): PayloadForm => admin.form as PayloadForm;

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({
    config: { blocksMap: {}, routes: { api: "/api" }, serverURL: "https://cms.example.com" },
    getEntityConfig: () => ({
      fields: [
        { name: "headline", type: "text" },
        {
          blocks: [
            {
              fields: [
                { name: "title", type: "text" },
                { name: "hidden", type: "checkbox" },
              ],
              slug: "hero",
            },
          ],
          name: "layout",
          type: "blocks",
        },
      ],
      slug: "pages",
      versions: { drafts: { autosave: { interval: 300 } } },
    }),
  }),
  useDocumentInfo: () => ({
    collectionSlug: "pages",
    docPermissions: { fields: true, read: true, update: true },
    id: 7,
    lastUpdateTime: admin.lastUpdateTime,
  }),
  useForm: () => ({
    addFieldRow: (args: never) => theForm().actions.add(args),
    disabled: false,
    dispatchFields: ({ path, value }: { path: string; value: unknown }) =>
      theForm().actions.set({ path, value }),
    getFields: () => theForm().read(),
    moveFieldRow: (args: never) => theForm().actions.move(args),
    removeFieldRow: (args: never) => theForm().actions.remove(args),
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

const settle = () =>
  act(async () => {
    for (let round = 0; round < 10; round += 1) {
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    }
  });

describe("an autosave of the open form", () => {
  let root: Root;
  let container: HTMLElement;
  let requests = 0;

  const render = () => act(() => root.render(<InlineEditReceiver rowVisibilityField="hidden" />));

  const autosave = async ({
    isSaved,
    staysModified = true,
  }: {
    isSaved: boolean;
    staysModified?: boolean;
  }) => {
    admin.isModified = true;
    render();
    admin.isSavingInTheBackground = true;
    render();
    if (isSaved) admin.lastUpdateTime += 1000;
    admin.isModified = staysModified;
    admin.isSavingInTheBackground = false;
    render();
    await settle();
  };

  const operateFromThePage = async (operation: object) => {
    requests += 1;
    await act(async () => {
      const message = new MessageEvent("message", {
        data: { ...LAYOUT, operation, requestId: `r-${requests}`, type: VE_ROW_OPERATION_TYPE },
        origin: PREVIEW_ORIGIN,
      });
      Object.defineProperty(message, "source", { value: admin.frame.contentWindow });
      window.dispatchEvent(message);
    });
    await settle();
  };

  const toldOfType = (type: string) =>
    admin.postToPreview.mock.calls
      .map(([message]) => message as { type: string })
      .filter((message) => message.type === type);

  beforeEach(async () => {
    admin.form = await payloadFormOf(STORED);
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

  it("that ends with the form still changed and nothing saved tells the page the document was not saved", async () => {
    await autosave({ isSaved: false });

    expect(toldOfType(VE_DOCUMENT_NOT_SAVED_TYPE)).toEqual([
      {
        collectionSlug: "pages",
        docId: "7",
        kind: "collection",
        locale: "en",
        type: VE_DOCUMENT_NOT_SAVED_TYPE,
      },
    ]);
    expect(admin.postToPreview).toHaveBeenLastCalledWith(expect.anything(), PREVIEW_ORIGIN);
  });

  it("that fails after a move of the page puts the rows of the form back in their stored order, keeping an edit made in the admin meanwhile", async () => {
    await operateFromThePage({ by: -1, rowId: "grid", type: "move" });
    expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([{ ok: true }]);
    expect(theForm().rowIdsOf("layout")).toEqual(["grid", "hero", "cta"]);
    theForm().actions.set({ path: "headline", value: "Edited in the admin" });

    await autosave({ isSaved: false });

    expect(theForm().rowIdsOf("layout")).toEqual(["hero", "grid", "cta"]);
    expect(theForm().valueAt("headline")).toBe("Edited in the admin");
    expect(toldOfType(VE_DOCUMENT_NOT_SAVED_TYPE)).toHaveLength(1);
  });

  it("that fails after a hide of the page shows the row again in the form", async () => {
    await operateFromThePage({ hidden: true, rowId: "grid", type: "setVisibility" });
    expect(theForm().valueAt("layout.1.hidden")).toBe(true);

    await autosave({ isSaved: false });

    expect(theForm().valueAt("layout.1.hidden")).toBe(false);
  });

  it("that fails leaves the next operation of the page alone in the form, for its own save", async () => {
    await operateFromThePage({ by: -1, rowId: "grid", type: "move" });
    await autosave({ isSaved: false });

    await operateFromThePage({ by: -1, rowId: "cta", type: "move" });
    await autosave({ isSaved: true, staysModified: false });

    expect(theForm().rowIdsOf("layout")).toEqual(["hero", "cta", "grid"]);
  });

  it("that fails after a saved operation takes back only what was not saved yet", async () => {
    await operateFromThePage({ by: -1, rowId: "grid", type: "move" });
    await autosave({ isSaved: true, staysModified: false });
    await operateFromThePage({ by: -1, rowId: "cta", type: "move" });

    await autosave({ isSaved: false });

    expect(theForm().rowIdsOf("layout")).toEqual(["grid", "hero", "cta"]);
  });

  it("that saved tells the page nothing of a failure and takes nothing back", async () => {
    await operateFromThePage({ by: -1, rowId: "grid", type: "move" });

    await autosave({ isSaved: true, staysModified: false });

    expect(toldOfType(VE_DOCUMENT_NOT_SAVED_TYPE)).toEqual([]);
    expect(theForm().rowIdsOf("layout")).toEqual(["grid", "hero", "cta"]);
  });

  it("that saved while the form was changed again tells the page nothing of a failure", async () => {
    await autosave({ isSaved: true });

    expect(toldOfType(VE_DOCUMENT_NOT_SAVED_TYPE)).toEqual([]);
  });

  it("that had nothing to save tells the page nothing of a failure", async () => {
    admin.isSavingInTheBackground = true;
    render();
    admin.isSavingInTheBackground = false;
    render();
    await settle();

    expect(toldOfType(VE_DOCUMENT_NOT_SAVED_TYPE)).toEqual([]);
  });
});
