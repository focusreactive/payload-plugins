import type { FormState } from "payload";
import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InlineEditReceiver } from "../../src/admin/inlineEditing/InlineEditReceiver";
import {
  VE_BLOCK_TEMPLATE_PATH,
  VE_OPEN_FORMS_TYPE,
  VE_ROW_OPERATION_ANSWER_TYPE,
  VE_ROW_OPERATION_TYPE,
  VE_ROW_OPTIONS_ANSWER_TYPE,
  VE_ROW_OPTIONS_REQUEST_TYPE,
  VE_ROW_PREPARE_TYPE,
} from "../../src/shared/protocol";

const PREVIEW_ORIGIN = "http://localhost:3333";

const EVERY_FIELD = vi.hoisted(() => ({ fields: true, read: true, update: true }));

const LAYOUT_ROWS = vi.hoisted(
  (): FormState => ({
    layout: {
      rows: [
        { blockType: "hero", id: "hero" },
        { blockType: "hero", id: "second" },
      ],
      value: 2,
    },
    "layout.0.id": { value: "hero" },
    "layout.0.title": { value: "Hello" },
    "layout.1.id": { value: "second" },
    "layout.1.title": { value: "Again" },
  })
);

const admin = vi.hoisted(() => {
  const postMessage = vi.fn();
  const frame = { contentWindow: { postMessage } };
  return {
    addFieldRow: vi.fn(),
    visibilityFields: [] as object[],
    dispatchFields: vi.fn(),
    getFormState: vi.fn(async (): Promise<unknown> => ({ state: {} })),
    fields: LAYOUT_ROWS,
    frame,
    iframeRef: { current: frame },
    isFormDisabled: false,
    moveFieldRow: vi.fn(),
    permissions: EVERY_FIELD as object,
    postToPreview: postMessage,
    removeFieldRow: vi.fn(),
    setModified: vi.fn(),
  };
});

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({
    config: { blocksMap: {}, routes: { api: "/api" }, serverURL: "https://cms.example.com" },
    getEntityConfig: () => ({
      fields: [
        {
          blocks: [
            { fields: [{ name: "title", type: "text" }, ...admin.visibilityFields], slug: "hero" },
          ],
          maxRows: 3,
          name: "layout",
          type: "blocks",
        },
      ],
      slug: "pages",
    }),
  }),
  useDocumentInfo: () => ({ collectionSlug: "pages", docPermissions: admin.permissions, id: 7 }),
  useForm: () => ({
    addFieldRow: admin.addFieldRow,
    disabled: admin.isFormDisabled,
    dispatchFields: admin.dispatchFields,
    getFields: () => ({ ...admin.fields }),
    moveFieldRow: admin.moveFieldRow,
    removeFieldRow: admin.removeFieldRow,
    setModified: admin.setModified,
  }),
  useFormBackgroundProcessing: () => false,
  useFormProcessing: () => false,
  useFormModified: () => false,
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

const LAYOUT = {
  collectionSlug: "pages",
  docId: "7",
  kind: "collection",
  locale: "en",
  path: "layout",
};

const post = ({
  data,
  origin = PREVIEW_ORIGIN,
  source = admin.frame.contentWindow as object,
}: {
  data: object;
  origin?: string;
  source?: object;
}) =>
  act(async () => {
    const message = new MessageEvent("message", { data, origin });
    Object.defineProperty(message, "source", { value: source });
    window.dispatchEvent(message);
    await Promise.resolve();
  });

const operation = (asked: object, field: object = LAYOUT) => ({
  ...field,
  operation: asked,
  requestId: "r-1",
  type: VE_ROW_OPERATION_TYPE,
});

const toldOfType = (type: string) =>
  admin.postToPreview.mock.calls
    .map(([message]) => message as { type: string })
    .filter((message) => message.type === type);

describe("the rows of the open form asked by the preview page", () => {
  let root: Root;
  let container: HTMLElement;

  const mount = (props: { rowOperations?: boolean; rowVisibilityField?: string } = {}) => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root.render(<InlineEditReceiver {...props} />));
  };

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    admin.permissions = EVERY_FIELD;
    admin.isFormDisabled = false;
    admin.fields = LAYOUT_ROWS;
    vi.clearAllMocks();
    admin.getFormState.mockResolvedValue({ state: {} });
    admin.addFieldRow.mockReset();
  });

  describe("with row operations on", () => {
    beforeEach(() => mount());

    it("tells the page that this admin supports rows", () => {
      expect(toldOfType(VE_OPEN_FORMS_TYPE)).toMatchObject([
        { supports: ["rows", "templates", "row-endpoints"] },
      ]);
    });

    it("answers the options of a field from the form, to the origin of the preview", async () => {
      await post({
        data: { ...LAYOUT, requestId: "r-1", rowId: "hero", type: VE_ROW_OPTIONS_REQUEST_TYPE },
      });

      expect(toldOfType(VE_ROW_OPTIONS_ANSWER_TYPE)).toEqual([
        {
          options: {
            addsRows: true,
            blocks: [{ label: "hero", slug: "hero" }],
            canUpdate: true,
            hidableRowIds: [],
            hiddenRowIds: [],
            isSortable: true,
            kind: "blocks",
            maxRows: 3,
            minRows: 0,
            readOnly: false,
            rowIds: ["hero", "second"],
          },
          requestId: "r-1",
          type: VE_ROW_OPTIONS_ANSWER_TYPE,
        },
      ]);
      expect(admin.postToPreview).toHaveBeenLastCalledWith(expect.anything(), PREVIEW_ORIGIN);
    });

    it("moves a row through the form of Payload by the index the form holds it at", async () => {
      await post({ data: operation({ by: -1, rowId: "second", type: "move" }) });

      expect(admin.moveFieldRow).toHaveBeenCalledWith({
        moveFromIndex: 1,
        moveToIndex: 0,
        path: "layout",
      });
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toEqual([
        { ok: true, requestId: "r-1", type: VE_ROW_OPERATION_ANSWER_TYPE },
      ]);
    });

    it("removes a row through the form of Payload and answers a token, not what the row held", async () => {
      await post({ data: operation({ rowId: "hero", type: "remove" }) });

      expect(admin.removeFieldRow).toHaveBeenCalledWith({ path: "layout", rowIndex: 0 });
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toEqual([
        {
          ok: true,
          requestId: "r-1",
          restoreToken: expect.any(String),
          type: VE_ROW_OPERATION_ANSWER_TYPE,
        },
      ]);
    });

    it("puts the removed row back through the form of Payload for the token it answered", async () => {
      await post({ data: operation({ rowId: "hero", type: "remove" }) });
      const [{ restoreToken }] = toldOfType(VE_ROW_OPERATION_ANSWER_TYPE) as unknown as [
        { restoreToken: string },
      ];
      admin.fields = {
        layout: { rows: [{ blockType: "hero", id: "second" }], value: 1 },
        "layout.0.id": { value: "second" },
        "layout.0.title": { value: "Again" },
      };

      await post({ data: operation({ token: restoreToken, type: "restore" }) });

      expect(admin.addFieldRow).toHaveBeenCalledWith({
        blockType: "hero",
        path: "layout",
        rowIndex: 0,
        schemaPath: "pages.layout",
        subFieldState: { id: { value: "hero" }, title: { value: "Hello" } },
      });
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE).at(-1)).toMatchObject({
        newRowId: "hero",
        ok: true,
      });
    });

    it("puts back no state the page posts and nothing for a token it makes up", async () => {
      admin.addFieldRow.mockImplementation(() => {
        admin.fields = {
          ...LAYOUT_ROWS,
          layout: {
            rows: [
              { blockType: "hero", id: "hero" },
              { blockType: "hero", id: "second" },
              { blockType: "hero", id: "added" },
            ],
            value: 3,
          },
        };
      });
      await post({
        data: operation({
          beside: "second",
          blockType: "hero",
          row: {
            blockType: "hero",
            state: { id: { value: "forged" }, title: { value: "Forged" } },
          },
          side: "after",
          type: "add",
        }),
      });
      await post({ data: operation({ token: "forged", type: "restore" }) });

      expect(admin.addFieldRow).toHaveBeenCalledOnce();
      expect(admin.addFieldRow).toHaveBeenCalledWith({
        blockType: "hero",
        path: "layout",
        rowIndex: 2,
        schemaPath: "pages.layout",
        subFieldState: {},
      });
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE).at(-1)).toMatchObject({
        ok: false,
        refusal: "changed",
      });
    });

    it("answers that the operation failed when the form throws", async () => {
      admin.removeFieldRow.mockImplementationOnce(() => {
        throw new Error("the form is gone");
      });

      await post({ data: operation({ rowId: "hero", type: "remove" }) });

      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toEqual([
        { ok: false, refusal: "failed", requestId: "r-1", type: VE_ROW_OPERATION_ANSWER_TYPE },
      ]);
    });

    it("still answers when the answer of an operation could not be posted", async () => {
      admin.postToPreview.mockImplementationOnce(() => {
        throw new Error("could not be cloned");
      });

      await post({ data: operation({ rowId: "hero", type: "remove" }) });

      expect(admin.removeFieldRow).toHaveBeenCalledOnce();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE).at(-1)).toEqual({
        ok: false,
        refusal: "failed",
        requestId: "r-1",
        type: VE_ROW_OPERATION_ANSWER_TYPE,
      });
    });

    it("duplicates a row as the fields of Payload do, and marks the form as modified", async () => {
      admin.dispatchFields.mockImplementation(() => {
        admin.fields = {
          ...LAYOUT_ROWS,
          layout: {
            rows: [
              { blockType: "hero", id: "hero" },
              { blockType: "hero", id: "copy" },
              { blockType: "hero", id: "second" },
            ],
            value: 3,
          },
        };
      });

      await post({ data: operation({ rowId: "hero", type: "duplicate" }) });

      expect(admin.dispatchFields).toHaveBeenCalledWith({
        path: "layout",
        rowIndex: 0,
        type: "DUPLICATE_ROW",
      });
      expect(admin.setModified).toHaveBeenCalledWith(true);
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
        { newRowId: "copy", ok: true },
      ]);
    });

    it("adds a block of a type the field declares through the form of Payload, at the index beside the row", async () => {
      admin.addFieldRow.mockImplementation(() => {
        admin.fields = {
          ...LAYOUT_ROWS,
          layout: {
            rows: [
              { blockType: "hero", id: "hero" },
              { blockType: "hero", id: "added" },
              { blockType: "hero", id: "second" },
            ],
            value: 3,
          },
        };
      });

      await post({
        data: operation({ beside: "hero", blockType: "hero", side: "after", type: "add" }),
      });

      expect(admin.addFieldRow).toHaveBeenCalledWith({
        blockType: "hero",
        path: "layout",
        rowIndex: 1,
        schemaPath: "pages.layout",
        subFieldState: {},
      });
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
        { newRowId: "added", ok: true },
      ]);
    });

    it("has Payload build the state of an empty row first and adds the row with it, so nothing of it is left to arrive later", async () => {
      admin.getFormState.mockResolvedValue({
        state: {
          id: { initialValue: "built", valid: true, value: "built" },
          title: { initialValue: "Default", valid: true, value: "Default" },
        },
      });

      await post({
        data: operation({ beside: "hero", blockType: "hero", side: "after", type: "add" }),
      });

      expect(admin.getFormState).toHaveBeenCalledWith(
        expect.objectContaining({ data: {}, schemaPath: "pages.layout.hero" })
      );
      expect(admin.addFieldRow).toHaveBeenCalledWith({
        blockType: "hero",
        path: "layout",
        rowIndex: 1,
        schemaPath: "pages.layout",
        subFieldState: { title: { initialValue: "Default", valid: true, value: "Default" } },
      });
    });

    it("prepares the state of a block the editor is about to pick, and adds it with no second call to Payload", async () => {
      admin.getFormState.mockResolvedValue({
        state: { title: { initialValue: "Default", valid: true, value: "Default" } },
      });

      await post({ data: { ...LAYOUT, blockType: "hero", type: VE_ROW_PREPARE_TYPE } });
      await post({ data: { ...LAYOUT, blockType: "hero", type: VE_ROW_PREPARE_TYPE } });
      expect(admin.getFormState).toHaveBeenCalledTimes(1);
      await post({
        data: operation({ beside: "hero", blockType: "hero", side: "after", type: "add" }),
      });

      expect(admin.getFormState).toHaveBeenCalledTimes(1);
      expect(admin.addFieldRow).toHaveBeenCalledWith(
        expect.objectContaining({
          blockType: "hero",
          subFieldState: { title: { initialValue: "Default", valid: true, value: "Default" } },
        })
      );
    });

    it("prepares nothing for a document whose form is not this one, and answers nothing", async () => {
      await post({
        data: { ...LAYOUT, blockType: "hero", docId: "8", type: VE_ROW_PREPARE_TYPE },
      });

      expect(admin.getFormState).not.toHaveBeenCalled();
      expect(admin.postToPreview).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: VE_ROW_OPERATION_ANSWER_TYPE }),
        expect.anything()
      );
    });

    describe("from a template", () => {
      const LAUNCH = { blockType: "hero", data: { title: "Launch" }, id: "t-1" };

      const BUILT: FormState = {
        blockType: { initialValue: "hero", valid: true, value: "hero" },
        id: { initialValue: "built", valid: true, value: "built" },
        title: { initialValue: "Launch", valid: true, value: "Launch" },
      };

      const fromTemplate = operation({
        beside: "hero",
        blockType: "hero",
        side: "after",
        templateId: "t-1",
        type: "add",
      });

      const answering = (answer: unknown, ok = true) =>
        vi.fn(() => Promise.resolve({ json: () => Promise.resolve(answer), ok } as Response));

      afterEach(() => vi.unstubAllGlobals());

      it("asks its own server for that one template, with the session of the editor", async () => {
        const fetch = answering({ template: LAUNCH });
        vi.stubGlobal("fetch", fetch);
        admin.getFormState.mockResolvedValue({ state: BUILT });

        await post({ data: fromTemplate });

        expect(fetch).toHaveBeenCalledTimes(1);
        const [[url, init]] = fetch.mock.calls as unknown as [[string, RequestInit]];
        expect(url).toBe(`/api${VE_BLOCK_TEMPLATE_PATH}`);
        expect(init).toMatchObject({ credentials: "include", method: "POST" });
        expect(JSON.parse(String(init.body))).toEqual({ ...LAYOUT, templateId: "t-1" });
      });

      it("has Payload build the state of the block from what the template holds", async () => {
        vi.stubGlobal("fetch", answering({ template: LAUNCH }));
        admin.getFormState.mockResolvedValue({ state: BUILT });

        await post({ data: fromTemplate });

        expect(admin.getFormState).toHaveBeenCalledWith(
          expect.objectContaining({
            collectionSlug: "pages",
            data: LAUNCH.data,
            id: 7,
            initialBlockData: LAUNCH.data,
            operation: "update",
            schemaPath: "pages.layout.hero",
            skipValidation: true,
          })
        );
      });

      it("adds the row through the form of Payload with the built state, under an id of the form", async () => {
        vi.stubGlobal("fetch", answering({ template: LAUNCH }));
        admin.getFormState.mockResolvedValue({ state: BUILT });
        admin.addFieldRow.mockImplementation(() => {
          admin.fields = {
            ...LAYOUT_ROWS,
            layout: {
              rows: [
                { blockType: "hero", id: "hero" },
                { blockType: "hero", id: "added" },
                { blockType: "hero", id: "second" },
              ],
              value: 3,
            },
          };
        });

        await post({ data: { ...fromTemplate, requestId: "r-from-template" } });

        expect(admin.addFieldRow).toHaveBeenCalledWith({
          blockType: "hero",
          path: "layout",
          rowIndex: 1,
          schemaPath: "pages.layout",
          subFieldState: {
            blockType: BUILT.blockType,
            title: BUILT.title,
          },
        });
        expect(
          toldOfType(VE_ROW_OPERATION_ANSWER_TYPE).filter(
            (answer) => (answer as { requestId?: string }).requestId === "r-from-template"
          )
        ).toMatchObject([{ ok: true }]);
      });

      it.each([
        ["the server knows no such template", { errors: [] }, false],
        ["the answer holds no template", { template: { id: "t-1" } }, true],
      ])("adds nothing when %s", async (_name, answer, ok) => {
        vi.stubGlobal("fetch", answering(answer, ok));

        await post({ data: fromTemplate });

        expect(admin.getFormState).not.toHaveBeenCalled();
        expect(admin.addFieldRow).not.toHaveBeenCalled();
        expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
          { ok: false, refusal: "failed" },
        ]);
      });

      it("adds nothing when the template is of another block than the page asked for", async () => {
        vi.stubGlobal("fetch", answering({ template: { ...LAUNCH, blockType: "banner" } }));

        await post({ data: fromTemplate });

        expect(admin.addFieldRow).not.toHaveBeenCalled();
        expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
          { ok: false, refusal: "not-editable" },
        ]);
      });

      it("asks for no template of a block the field does not declare", async () => {
        const fetch = answering({ template: LAUNCH });
        vi.stubGlobal("fetch", fetch);

        await post({
          data: operation({
            beside: "hero",
            blockType: "banner",
            side: "after",
            templateId: "t-1",
            type: "add",
          }),
        });

        expect(fetch).not.toHaveBeenCalled();
        expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
          { ok: false, refusal: "not-editable" },
        ]);
      });

      it.each([
        ["builds no state", () => admin.getFormState.mockResolvedValue({ state: null })],
        ["fails to build it", () => admin.getFormState.mockRejectedValue(new Error("no state"))],
      ])("adds nothing when Payload %s", async (_name, arrange) => {
        vi.stubGlobal("fetch", answering({ template: LAUNCH }));
        arrange();

        await post({ data: fromTemplate });

        expect(admin.addFieldRow).not.toHaveBeenCalled();
        expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
          { ok: false, refusal: "failed" },
        ]);
      });
    });

    it("adds no block of a type the field does not declare", async () => {
      await post({
        data: operation({ beside: "hero", blockType: "banner", side: "after", type: "add" }),
      });

      expect(admin.addFieldRow).not.toHaveBeenCalled();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
        { ok: false, refusal: "not-editable" },
      ]);
    });

    it("refuses a row the form no longer holds as changed elsewhere, and changes nothing", async () => {
      await post({ data: operation({ by: 1, rowId: "gone", type: "move" }) });

      expect(admin.moveFieldRow).not.toHaveBeenCalled();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toEqual([
        { ok: false, refusal: "changed", requestId: "r-1", type: VE_ROW_OPERATION_ANSWER_TYPE },
      ]);
    });

    it("refuses an editor who may not update the field", async () => {
      admin.permissions = { fields: { layout: { read: true } }, read: true, update: true };
      act(() => root.render(<InlineEditReceiver />));

      await post({ data: operation({ rowId: "hero", type: "remove" }) });

      expect(admin.removeFieldRow).not.toHaveBeenCalled();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
        { ok: false, refusal: "not-editable" },
      ]);
    });

    it("refuses an operation on a document whose form is not this one", async () => {
      await post({
        data: operation({ by: 1, rowId: "hero", type: "move" }, { ...LAYOUT, docId: "8" }),
      });

      expect(admin.moveFieldRow).not.toHaveBeenCalled();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
        { ok: false, refusal: "not-editable" },
      ]);
    });

    it("refuses an operation it cannot read", async () => {
      await post({ data: operation({ rowId: "hero", type: "shuffle" }) });

      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
        { ok: false, refusal: "not-editable" },
      ]);
    });

    it("answers no options for a document whose form is not this one", async () => {
      await post({
        data: {
          ...LAYOUT,
          docId: "8",
          requestId: "r-2",
          rowId: "hero",
          type: VE_ROW_OPTIONS_REQUEST_TYPE,
        },
      });

      expect(toldOfType(VE_ROW_OPTIONS_ANSWER_TYPE)).toEqual([
        { options: null, requestId: "r-2", type: VE_ROW_OPTIONS_ANSWER_TYPE },
      ]);
    });

    it("takes an operation only from the Live Preview window, on the origin of its URL", async () => {
      const move = operation({ by: -1, rowId: "second", type: "move" });

      await post({ data: move, origin: "https://elsewhere.example.com" });
      await post({ data: move, source: {} });

      expect(admin.moveFieldRow).not.toHaveBeenCalled();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toEqual([]);
    });

    it("leaves a message without a request id or a field alone", async () => {
      await post({ data: { ...operation({ by: 1, rowId: "hero", type: "move" }), requestId: 1 } });
      await post({ data: { operation: {}, requestId: "r-1", type: VE_ROW_OPERATION_TYPE } });

      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toEqual([]);
    });
  });

  describe("with a field that hides a row", () => {
    const HIDABLE = {
      ...LAYOUT_ROWS,
      "layout.1._hidden": { initialValue: true, valid: true, value: true },
    };

    beforeEach(() => {
      admin.visibilityFields = [{ name: "_hidden", type: "checkbox" }];
      admin.fields = HIDABLE;
      mount({ rowVisibilityField: "_hidden" });
    });

    afterEach(() => {
      admin.visibilityFields = [];
    });

    it("tells the page which rows can be hidden and which are", async () => {
      await post({
        data: { ...LAYOUT, requestId: "r-1", rowId: "hero", type: VE_ROW_OPTIONS_REQUEST_TYPE },
      });

      expect(toldOfType(VE_ROW_OPTIONS_ANSWER_TYPE)).toMatchObject([
        { options: { hidableRowIds: ["hero", "second"], hiddenRowIds: ["second"] } },
      ]);
    });

    it("hides a row by writing that field through the form of Payload, and marks the form as modified", async () => {
      await post({ data: operation({ hidden: true, rowId: "hero", type: "setVisibility" }) });

      expect(admin.dispatchFields).toHaveBeenCalledWith({
        path: "layout.0._hidden",
        type: "UPDATE",
        value: true,
      });
      expect(admin.setModified).toHaveBeenCalledWith(true);
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE).at(-1)).toMatchObject({ ok: true });
    });

    it("shows a hidden row the same way", async () => {
      await post({ data: operation({ hidden: false, rowId: "second", type: "setVisibility" }) });

      expect(admin.dispatchFields).toHaveBeenCalledWith({
        path: "layout.1._hidden",
        type: "UPDATE",
        value: false,
      });
    });
  });

  describe("without a field that hides a row", () => {
    beforeEach(() => mount());

    it("refuses to hide a row and tells the page of none that can be", async () => {
      await post({ data: operation({ hidden: true, rowId: "hero", type: "setVisibility" }) });

      expect(admin.dispatchFields).not.toHaveBeenCalled();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toMatchObject([
        { ok: false, refusal: "not-editable" },
      ]);
    });
  });

  describe("with row operations off", () => {
    beforeEach(() => mount({ rowOperations: false }));

    it("tells the page that this admin supports no rows", () => {
      expect(toldOfType(VE_OPEN_FORMS_TYPE)).toMatchObject([{ supports: [] }]);
    });

    it("neither runs an operation nor answers it", async () => {
      await post({ data: operation({ by: -1, rowId: "second", type: "move" }) });
      await post({
        data: { ...LAYOUT, requestId: "r-1", rowId: "hero", type: VE_ROW_OPTIONS_REQUEST_TYPE },
      });

      expect(admin.moveFieldRow).not.toHaveBeenCalled();
      expect(toldOfType(VE_ROW_OPERATION_ANSWER_TYPE)).toEqual([]);
      expect(toldOfType(VE_ROW_OPTIONS_ANSWER_TYPE)).toEqual([]);
    });
  });
});
