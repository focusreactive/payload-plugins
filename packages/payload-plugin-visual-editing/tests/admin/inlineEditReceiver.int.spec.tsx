import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { VeOpenFormsMessage } from "../../src/shared/protocol";

import { InlineEditReceiver } from "../../src/admin/inlineEditing/InlineEditReceiver";
import {
  ROWS_SETTLE_CHECK_MS,
  ROW_OPERATION_TIME_LIMIT_MS,
} from "../../src/admin/inlineEditing/settlingRows";
import { createOpenForms, OpenFormsContext } from "../../src/admin/openField/openForms";
import {
  VE_DOCUMENT_SAVED_TYPE,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_FIELD_EDIT_REFUSED_TYPE,
  VE_FIELD_EDIT_TYPE,
  VE_FIELDS_RENDERED_TYPE,
  VE_FRAME_HELLO_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_RICH_TEXT_EDIT_TYPE,
} from "../../src/shared/protocol";

const PREVIEW_ORIGIN = "http://localhost:3333";

const EVERY_FIELD = vi.hoisted(() => ({ fields: true, read: true, update: true }));

const TITLE_READ_ONLY = { fields: { title: { read: true } }, read: true, update: true };

const admin = vi.hoisted(() => {
  const postMessage = vi.fn();
  const frame = { contentWindow: { postMessage } };
  return {
    permissions: EVERY_FIELD as object,
    postToPreview: postMessage,
    dispatchFields: vi.fn(),
    getFormState: vi.fn(),
    isFormDisabled: false,
    isModified: false,
    holdsFiles: false,
    autosaves: false,
    isSavingInTheBackground: false,
    fields: { title: { value: "Title" } } as Record<string, { value: unknown }>,
    frame,
    iframeRef: { current: frame },
    setModified: vi.fn(),
  };
});

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({
    config: { blocksMap: {}, routes: { api: "/api" }, serverURL: "https://cms.example.com" },
    getEntityConfig: () => ({
      fields: [{ name: "title", type: "text" }],
      ...(admin.holdsFiles && { upload: true }),
      ...(admin.autosaves && { versions: { drafts: { autosave: { interval: 300 } } } }),
    }),
  }),
  useDocumentInfo: () => ({ collectionSlug: "page", docPermissions: admin.permissions, id: 7 }),
  useFormBackgroundProcessing: () => admin.isSavingInTheBackground,
  useFormProcessing: () => false,
  useFormModified: () => admin.isModified,
  useForm: () => ({
    disabled: admin.isFormDisabled,
    dispatchFields: admin.dispatchFields,
    getFields: () => ({ ...admin.fields }),
    setModified: admin.setModified,
  }),
  useLivePreviewContext: () => ({
    iframeRef: admin.iframeRef,
    isLivePreviewing: true,
    popupRef: { current: null },
    previewWindowType: "iframe",
    url: `${PREVIEW_ORIGIN}/en/home`,
  }),
  useLocale: () => ({ code: "en" }),
  useServerFunctions: () => ({ getFormState: admin.getFormState }),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const EDIT = {
  collectionSlug: "page",
  docId: "7",
  key: "title",
  kind: "collection",
  locale: "en",
  type: VE_FIELD_EDIT_TYPE,
  value: "New title",
};

const postEdit = ({
  data = EDIT as object,
  origin = PREVIEW_ORIGIN,
  source = admin.frame.contentWindow as object,
} = {}) =>
  act(() => {
    const message = new MessageEvent("message", { data, origin });
    Object.defineProperty(message, "source", { value: source });
    window.dispatchEvent(message);
  });

describe("InlineEditReceiver", () => {
  let root: Root;
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root.render(<InlineEditReceiver />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    admin.permissions = EVERY_FIELD;
    admin.isModified = false;
    admin.holdsFiles = false;
    admin.autosaves = false;
    admin.isSavingInTheBackground = false;
    admin.fields = { title: { value: "Title" } };
    vi.clearAllMocks();
  });

  it("writes an edit of the preview page into the form and marks the form as changed", () => {
    postEdit();

    expect(admin.dispatchFields).toHaveBeenCalledWith({
      path: "title",
      type: "UPDATE",
      value: "New title",
    });
    expect(admin.setModified).toHaveBeenCalledWith(true);
  });

  describe("when the document autosaves in the background", () => {
    const rerender = () => act(() => root.render(<InlineEditReceiver />));
    const savedNews = () =>
      admin.postToPreview.mock.calls
        .map(([message]) => message as { type: string })
        .filter(({ type }) => type === VE_DOCUMENT_SAVED_TYPE);

    const edited = () => {
      postEdit();
      admin.isModified = true;
      rerender();
    };

    it("tells the page the draft was saved once the form is no longer modified", () => {
      act(() => root.unmount());
      admin.autosaves = true;
      root = createRoot(container);
      rerender();
      edited();
      expect(savedNews()).toEqual([]);

      admin.isModified = false;
      rerender();

      expect(savedNews()).toEqual([
        expect.objectContaining({ collectionSlug: "page", docId: "7", locale: "en" }),
      ]);
    });

    it("tells nothing for a document that is saved by hand", () => {
      edited();

      admin.isModified = false;
      rerender();

      expect(savedNews()).toEqual([]);
    });
  });

  describe("when an edit brings the form back to what it held before the edits", () => {
    const editTo = (value: string) => {
      postEdit({ data: { ...EDIT, value } });
      admin.fields = { ...admin.fields, title: { value } };
      admin.isModified = true;
      act(() => root.render(<InlineEditReceiver />));
    };

    it("marks the form as unchanged again", () => {
      editTo("New title");

      editTo("Title");

      expect(admin.setModified.mock.calls.map(([isModified]) => isModified)).toEqual([true, false]);
    });

    it("keeps the form of a document of an upload collection changed, since a picked file is not one of its fields", () => {
      admin.holdsFiles = true;
      act(() => root.render(<InlineEditReceiver />));

      editTo("New title");
      editTo("Title");

      expect(admin.setModified.mock.calls.map(([isModified]) => isModified)).toEqual([true, true]);
    });

    describe("of a document that autosaves its draft", () => {
      const AUTOSAVE_INTERVAL_MS = 300;

      beforeEach(() => {
        vi.useFakeTimers();
        admin.autosaves = true;
        act(() => root.render(<InlineEditReceiver />));
      });

      afterEach(() => vi.useRealTimers());

      const modifiedStates = () => admin.setModified.mock.calls.map(([isModified]) => isModified);

      it("marks the form unchanged when the value comes back before an autosave could take the edited one", () => {
        editTo("New title");
        vi.advanceTimersByTime(AUTOSAVE_INTERVAL_MS / 3);

        editTo("Title");

        expect(modifiedStates()).toEqual([true, false]);
      });

      it("does not tell the page a draft was saved when the form went unchanged by its own revert", () => {
        editTo("New title");
        editTo("Title");

        admin.isModified = false;
        act(() => root.render(<InlineEditReceiver />));

        expect(
          admin.postToPreview.mock.calls.filter(
            ([message]) => (message as { type: string }).type === VE_DOCUMENT_SAVED_TYPE
          )
        ).toEqual([]);
      });

      it("tells the page a draft was saved when a save, not a revert, left the form unchanged after one", () => {
        editTo("New title");
        editTo("Title");
        admin.isModified = false;
        act(() => root.render(<InlineEditReceiver />));

        editTo("Another title");
        admin.isModified = false;
        act(() => root.render(<InlineEditReceiver />));

        expect(
          admin.postToPreview.mock.calls.filter(
            ([message]) => (message as { type: string }).type === VE_DOCUMENT_SAVED_TYPE
          )
        ).toHaveLength(1);
      });

      it("keeps the form changed when an autosave could have taken the edited value, so the value brought back is autosaved too", () => {
        editTo("New title");
        vi.advanceTimersByTime(AUTOSAVE_INTERVAL_MS + 100);

        editTo("Title");

        expect(modifiedStates()).toEqual([true, true]);
      });

      it("keeps the form changed when the value comes back while an autosave runs", () => {
        editTo("New title");
        admin.isSavingInTheBackground = true;
        act(() => root.render(<InlineEditReceiver />));

        editTo("Title");

        expect(modifiedStates()).toEqual([true, true]);
      });
    });

    it("keeps the form changed when it held other unsaved changes before the edits", () => {
      admin.isModified = true;
      act(() => root.render(<InlineEditReceiver />));

      editTo("New title");
      editTo("Title");

      expect(admin.setModified.mock.calls.map(([isModified]) => isModified)).toEqual([true, true]);
    });

    it("keeps the form changed when another field changed after the edits began", () => {
      admin.fields = { ...admin.fields, lead: { value: "Lead" } };
      editTo("New title");
      admin.fields = { ...admin.fields, lead: { value: "Lead changed" } };

      editTo("Title");

      expect(admin.setModified.mock.calls.map(([isModified]) => isModified)).toEqual([true, true]);
    });
  });

  it("ignores an edit from another origin", () => {
    postEdit({ origin: "https://elsewhere.example" });

    expect(admin.dispatchFields).not.toHaveBeenCalled();
  });

  it("ignores an edit from a window that is not the preview", () => {
    postEdit({ source: {} });

    expect(admin.dispatchFields).not.toHaveBeenCalled();
  });

  describe("while a row the form just added is still loading", () => {
    const LOADING = { layout: { rows: [{ id: "new", isLoading: true }], value: 1 } };

    const LOADED = { layout: { rows: [{ id: "new", isLoading: false }], value: 1 } };

    const writtenValues = () =>
      admin.dispatchFields.mock.calls.map(([update]) => (update as { value: unknown }).value);

    beforeEach(() => {
      vi.useFakeTimers();
      admin.fields = { ...admin.fields, ...LOADING } as never;
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("holds an edit back until the form has the answer of the server, which would write over it", async () => {
      postEdit();
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(admin.dispatchFields).not.toHaveBeenCalled();

      admin.fields = { ...admin.fields, ...LOADED } as never;
      await act(() => vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS));

      expect(writtenValues()).toEqual(["New title"]);
    });

    it("writes the edits it held in the order they came, and the next one at once", async () => {
      postEdit();
      postEdit({ data: { ...EDIT, value: "Newer title" } });
      admin.fields = { ...admin.fields, ...LOADED } as never;
      await act(() => vi.advanceTimersByTimeAsync(ROWS_SETTLE_CHECK_MS));

      postEdit({ data: { ...EDIT, value: "Newest title" } });

      expect(writtenValues()).toEqual(["New title", "Newer title", "Newest title"]);
    });

    it("tells the page the edit was not saved when the form never gets its answer", async () => {
      postEdit();
      await act(() =>
        vi.advanceTimersByTimeAsync(ROW_OPERATION_TIME_LIMIT_MS + ROWS_SETTLE_CHECK_MS)
      );

      expect(admin.dispatchFields).not.toHaveBeenCalled();
      expect(admin.postToPreview).toHaveBeenCalledWith(
        expect.objectContaining({
          key: "title",
          reason: "failed",
          type: VE_FIELD_EDIT_REFUSED_TYPE,
        }),
        PREVIEW_ORIGIN
      );
    });
  });

  it("tells the preview page when it cannot write an edit of its document", () => {
    postEdit({ data: { ...EDIT, key: "missing" } });

    expect(admin.dispatchFields).not.toHaveBeenCalled();
    expect(admin.setModified).not.toHaveBeenCalled();
    expect(admin.postToPreview).toHaveBeenCalledWith(
      {
        collectionSlug: "page",
        docId: "7",
        key: "missing",
        kind: "collection",
        locale: "en",
        reason: "not-editable",
        type: VE_FIELD_EDIT_REFUSED_TYPE,
      },
      PREVIEW_ORIGIN
    );
  });

  it("refuses an edit of a field the user may read and not update", () => {
    admin.permissions = TITLE_READ_ONLY;
    act(() => root.render(<InlineEditReceiver />));

    postEdit();

    expect(admin.dispatchFields).not.toHaveBeenCalled();
    expect(admin.setModified).not.toHaveBeenCalled();
    expect(admin.postToPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        key: "title",
        reason: "not-editable",
        type: VE_FIELD_EDIT_REFUSED_TYPE,
      }),
      PREVIEW_ORIGIN
    );
  });

  it("refuses an edit while the form cannot be changed", () => {
    admin.isFormDisabled = true;
    act(() => root.render(<InlineEditReceiver />));

    postEdit();
    admin.isFormDisabled = false;

    expect(admin.dispatchFields).not.toHaveBeenCalled();
    expect(admin.postToPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        key: "title",
        reason: "not-editable",
        type: VE_FIELD_EDIT_REFUSED_TYPE,
      }),
      PREVIEW_ORIGIN
    );
  });

  it.each([VE_FIELD_EDIT_TYPE, VE_RICH_TEXT_EDIT_TYPE])(
    "refuses a %s of another document, which the page pinned to a form that now holds another one",
    (type) => {
      admin.postToPreview.mockClear();

      postEdit({ data: { ...EDIT, docId: "8", type } });

      expect(admin.dispatchFields).not.toHaveBeenCalled();
      expect(admin.postToPreview).toHaveBeenCalledWith(
        {
          collectionSlug: "page",
          docId: "8",
          key: "title",
          kind: "collection",
          locale: "en",
          reason: "not-editable",
          type: VE_FIELD_EDIT_REFUSED_TYPE,
        },
        PREVIEW_ORIGIN
      );
    }
  );

  describe("calls an endpoint for the preview page", () => {
    const EDIT_OF_THE_HEADER = { ...EDIT, collectionSlug: "header", docId: "3" };

    const ask = (source: object = admin.frame.contentWindow) =>
      postEdit({
        data: {
          body: EDIT_OF_THE_HEADER,
          path: VE_FIELD_EDIT_PATH,
          requestId: "r-1",
          type: VE_ENDPOINT_REQUEST_TYPE,
        },
        source,
      });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("with the session of the editor, and tells the page the answer", async () => {
      const fetchEndpoint = vi.fn(() =>
        Promise.resolve({ json: () => Promise.resolve({ saved: true }), ok: true } as Response)
      );
      vi.stubGlobal("fetch", fetchEndpoint);

      ask();
      await act(() => Promise.resolve());

      expect(fetchEndpoint).toHaveBeenCalledWith(
        `https://cms.example.com/api${VE_FIELD_EDIT_PATH}`,
        expect.objectContaining({
          body: JSON.stringify(EDIT_OF_THE_HEADER),
          credentials: "include",
        })
      );
      expect(admin.postToPreview).toHaveBeenCalledWith(
        { answer: { saved: true }, ok: true, requestId: "r-1", type: VE_ENDPOINT_ANSWER_TYPE },
        PREVIEW_ORIGIN
      );
      expect(admin.dispatchFields).not.toHaveBeenCalled();
    });

    it("only for the preview window", () => {
      const fetchEndpoint = vi.fn();
      vi.stubGlobal("fetch", fetchEndpoint);

      ask({});

      expect(fetchEndpoint).not.toHaveBeenCalled();
    });
  });

  describe("tells the preview page which forms are open", () => {
    const PAGE = { collectionSlug: "page", docId: "7", kind: "collection" };
    const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" };

    const toldOpenForms = () =>
      admin.postToPreview.mock.calls
        .map(([message]) => message as VeOpenFormsMessage)
        .filter(({ type }) => type === VE_OPEN_FORMS_TYPE);

    it("as soon as it hears the page, with the document whose form takes the edits", () => {
      expect(toldOpenForms()).toEqual([
        {
          open: [],
          supports: ["rows", "templates", "row-endpoints"],
          takesEdits: { ...PAGE, locale: "en" },
          type: VE_OPEN_FORMS_TYPE,
        },
      ]);
      expect(admin.postToPreview).toHaveBeenCalledWith(expect.anything(), PREVIEW_ORIGIN);
    });

    it("again when the page announces its fields or a frame says hello, as a page that loaded again forgot them", () => {
      admin.postToPreview.mockClear();

      postEdit({ data: { pageId: "p-1", rendered: [], type: VE_FIELDS_RENDERED_TYPE } });
      postEdit({ data: { type: VE_FRAME_HELLO_TYPE } });
      postEdit({ data: { type: VE_OPEN_FORMS_REQUEST_TYPE } });

      expect(toldOpenForms()).toHaveLength(3);
    });

    it("again when a form of another document opens in a drawer and when it closes", () => {
      const openForms = createOpenForms();
      act(() =>
        root.render(
          <OpenFormsContext.Provider value={openForms}>
            <InlineEditReceiver />
          </OpenFormsContext.Provider>
        )
      );
      const closePageForm = openForms.announce({
        document: PAGE as never,
        readFormState: () => ({}),
      });
      admin.postToPreview.mockClear();

      const closeDrawer = openForms.announce({
        document: HEADER as never,
        readFormState: () => ({}),
      });
      closeDrawer();
      closePageForm();

      expect(toldOpenForms().map(({ open }) => open)).toEqual([[PAGE, HEADER], [PAGE], []]);
    });
  });

  it("stops listening when it unmounts", () => {
    act(() => root.render(null));

    postEdit();

    expect(admin.dispatchFields).not.toHaveBeenCalled();
  });
});
