import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InlineEditReceiver } from "../../src/admin/inlineEditing/InlineEditReceiver";
import { VE_FIELD_EDIT_REFUSED_TYPE, VE_FIELD_EDIT_TYPE } from "../../src/shared/protocol";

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
    config: { blocksMap: {} },
    getEntityConfig: () => ({
      fields: [{ name: "title", type: "text" }],
      ...(admin.holdsFiles && { upload: true }),
      ...(admin.autosaves && { versions: { drafts: { autosave: { interval: 300 } } } }),
    }),
  }),
  useDocumentInfo: () => ({ collectionSlug: "page", docPermissions: admin.permissions, id: 7 }),
  useFormBackgroundProcessing: () => admin.isSavingInTheBackground,
  useFormModified: () => admin.isModified,
  useForm: () => ({
    disabled: admin.isFormDisabled,
    dispatchFields: admin.dispatchFields,
    getFields: () => admin.fields,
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

  it("says nothing about an edit of another document, which another form may take", () => {
    postEdit({ data: { ...EDIT, docId: "8" } });

    expect(admin.dispatchFields).not.toHaveBeenCalled();
    expect(admin.postToPreview).not.toHaveBeenCalled();
  });

  it("stops listening when it unmounts", () => {
    act(() => root.render(null));

    postEdit();

    expect(admin.dispatchFields).not.toHaveBeenCalled();
  });
});
