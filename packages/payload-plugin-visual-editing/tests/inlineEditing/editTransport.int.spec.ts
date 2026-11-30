import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminEditChannel } from "../../src/client/inlineEditing/adminEditChannel";
import type { AdminForms } from "../../src/client/inlineEditing/adminForms";
import type { EditRoutes } from "../../src/client/inlineEditing/editRoutes";
import type {
  EditTransport,
  FieldEdit,
  ShownImage,
} from "../../src/client/inlineEditing/editTransport";
import type { EndpointReply } from "../../src/shared/endpointCaller";
import type { VeEditedField, VeEditorState } from "../../src/shared/protocol";
import type { EndpointsInMemory } from "../support/endpoints";

import {
  createAdminEditChannel,
  MEDIA_PICK_TIME_LIMIT_MS,
} from "../../src/client/inlineEditing/adminEditChannel";
import { createAdminForms } from "../../src/client/inlineEditing/adminForms";
import { createEditRoutes, endpointsOf } from "../../src/client/inlineEditing/editRoutes";
import {
  createEditTransport,
  EDIT_SAVE_PAUSE_MS,
  EDIT_SEND_PAUSE_MS,
} from "../../src/client/inlineEditing/editTransport";
import { KEEPALIVE_BODY_LIMIT } from "../../src/shared/endpointCaller";
import {
  VE_DOCUMENT_SAVED_TYPE,
  VE_DOCUMENT_WRITTEN_TYPE,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_FIELD_EDIT_REFUSED_TYPE,
  VE_FIELD_EDIT_TYPE,
  VE_MEDIA_PICK_CANCELLED_TYPE,
  VE_MEDIA_PICKED_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_PICK_MEDIA_TYPE,
  VE_RICH_TEXT_EDIT_ENDED_TYPE,
  VE_RICH_TEXT_EDIT_TYPE,
} from "../../src/shared/protocol";

import { editorState, paragraph, textNode } from "../support/editorState";
import { endpointsInMemory } from "../support/endpoints";

import {
  ADMIN_ORIGIN,
  postFromAdmin,
  restorePreviewWindow,
  stubAdminWindow,
  stubOpenerWindow,
} from "../support/previewWindow";

const PAYLOAD_API = "https://cms.example.com/api";

const TITLE = { collectionSlug: "page", docId: "1", key: "title", kind: "collection" } as const;

const LEAD = { ...TITLE, key: "lead" };

const BODY = { ...TITLE, key: "body" };

const IMAGE = { ...TITLE, key: "image" };

const STATE = editorState(paragraph(textNode("Hello")));

const CHANGED_STATE = editorState(paragraph(textNode("Hello world")));

const LIGHTHOUSE = {
  filename: "lighthouse.jpg",
  id: 9,
  thumbnailUrl: "/media/lighthouse-thumb.jpg",
  url: "/media/lighthouse.jpg",
};

const onEdited = vi.fn();

const ctx = { adminOrigin: ADMIN_ORIGIN, onEdited, payloadApi: PAYLOAD_API };

const answerOf = (saved: boolean, ok = true): EndpointReply => ({ answer: { saved }, ok });

const storedAnswerOf = (value: unknown): EndpointReply => ({
  answer: { saved: true, value },
  ok: true,
});

const withoutAutosave = (): EndpointReply => ({
  answer: { autosave: false, saved: true },
  ok: true,
});

const refusalOf = (reason: unknown): EndpointReply => ({
  answer: { reason, saved: false },
  ok: false,
});

const savedResponse = () =>
  ({ json: () => Promise.resolve({ saved: true }), ok: true }) as Response;

type PageImage = ShownImage & {
  show: ReturnType<typeof vi.fn>;
  openField: ReturnType<typeof vi.fn>;
  putBack: ReturnType<typeof vi.fn>;
};

const pageImage = (shownMediaId: string | null = null): PageImage => {
  const putBack = vi.fn();
  return { openField: vi.fn(), putBack, show: vi.fn(() => putBack), shownMediaId };
};

type Start = { adminForms?: AdminForms; throughFetch?: boolean };

describe("the transport of an edit", () => {
  let transport: EditTransport;
  let routes: EditRoutes;
  let channel: AdminEditChannel;
  let holdsAnyForm: boolean;
  let statuses: string[];
  let refusals: (string | undefined)[];
  let endpoints: EndpointsInMemory;

  const start = ({ adminForms, throughFetch = false }: Start = {}) => {
    channel = createAdminEditChannel(window, () => ctx.adminOrigin);
    const live = endpointsOf(channel, () => ctx.payloadApi, window);
    endpoints = endpointsInMemory(live.adminAt);
    routes = createEditRoutes({
      adminForms,
      endpoints: throughFetch ? { ...endpoints, ofThePage: live.ofThePage } : endpoints,
      holdsAnyForm: () => holdsAnyForm,
      win: window,
    });
    transport = createEditTransport(
      () => ctx,
      (status, refusal) => {
        statuses.push(status);
        refusals.push(refusal);
      },
      routes,
      channel
    );
  };

  const beginEdit = (field: VeEditedField, startedFrom: string) =>
    transport.beginEdit(field, startedFrom);

  const beginRichTextEdit = (field: VeEditedField, startedFrom: VeEditorState) =>
    transport.beginEdit(field, startedFrom);

  const save = (field: VeEditedField, startedFrom: string, value: string) => {
    const edit = beginEdit(field, startedFrom);
    edit.change(value);
    edit.end();
  };

  const saveRichText = (field: VeEditedField, startedFrom: VeEditorState, value: VeEditorState) => {
    const edit = beginRichTextEdit(field, startedFrom);
    edit.change(value);
    edit.end();
    return edit;
  };

  const settle = () => vi.advanceTimersByTimeAsync(0);

  const sentBodies = () =>
    endpoints.posted.map(({ body }) => JSON.parse(JSON.stringify(body)) as Record<string, unknown>);

  const answerOnce = (reply: EndpointReply) => endpoints.replyOnce(() => Promise.resolve(reply));

  const answerAlways = (reply: EndpointReply) =>
    endpoints.replyAlways(() => Promise.resolve(reply));

  const formOf = (field: VeEditedField) => endpoints.windowOf(routes.senderOf(field).form());

  beforeEach(() => {
    vi.useFakeTimers();
    holdsAnyForm = false;
    statuses = [];
    refusals = [];
    onEdited.mockClear();
  });

  afterEach(() => {
    transport.dispose();
    channel.dispose();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe("of a page next to the admin", () => {
    const postToAdmin = vi.fn();

    const posted = () => postToAdmin.mock.calls.map(([message]) => message as unknown);

    const picks = () =>
      posted().filter((message) => (message as { type: string }).type === VE_PICK_MEDIA_TYPE);

    const savedInTheAdmin = (document: unknown) =>
      postFromAdmin({ ...(document as object), type: VE_DOCUMENT_SAVED_TYPE });

    const refusedByTheForm = (field: VeEditedField, reason?: string) =>
      postFromAdmin({ ...field, ...(reason && { reason }), type: VE_FIELD_EDIT_REFUSED_TYPE });

    beforeEach(() => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
      start();
    });

    it("posts the latest value to the admin once the editor pauses, without the base its form has no use for", () => {
      const edit = beginEdit(TITLE, "Shown");
      edit.change("H");
      edit.change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS - 1);
      expect(postToAdmin).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);

      expect(posted()).toEqual([{ ...TITLE, type: VE_FIELD_EDIT_TYPE, value: "Hello" }]);
      expect(postToAdmin).toHaveBeenCalledWith(expect.anything(), ADMIN_ORIGIN);
      expect(endpoints.posted).toEqual([]);
    });

    it("posts an edited rich text state as a message of its own", () => {
      beginRichTextEdit(BODY, STATE).change(CHANGED_STATE);
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      expect(posted()).toEqual([{ ...BODY, state: CHANGED_STATE, type: VE_RICH_TEXT_EDIT_TYPE }]);
      expect(onEdited).not.toHaveBeenCalled();
    });

    it("posts a rich text state it would hold on a page of its own, as the form keeps every node", () => {
      const edit = beginRichTextEdit(BODY, STATE);

      edit.hold(CHANGED_STATE);
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      expect(edit.goesToTheAdmin()).toBe(true);
      expect(posted()).toEqual([{ ...BODY, state: CHANGED_STATE, type: VE_RICH_TEXT_EDIT_TYPE }]);
    });

    it("keeps the edits of two fields apart", () => {
      beginEdit(TITLE, "").change("Title");
      beginEdit(LEAD, "").change("Lead");

      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      expect(posted().map((message) => (message as { key: string }).key)).toEqual([
        "title",
        "lead",
      ]);
    });

    it("posts at once when the edit ends", () => {
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Hello");

      edit.end();

      expect(postToAdmin).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      expect(postToAdmin).toHaveBeenCalledTimes(1);
    });

    it("tells the admin a rich text edit ended after its last state", () => {
      const edit = beginRichTextEdit(BODY, STATE);
      edit.change(CHANGED_STATE);

      edit.end();

      expect(posted()).toEqual([
        { ...BODY, state: CHANGED_STATE, type: VE_RICH_TEXT_EDIT_TYPE },
        { ...BODY, type: VE_RICH_TEXT_EDIT_ENDED_TYPE },
      ]);
    });

    it("tells the admin of no end of a text edit", () => {
      save(TITLE, "Shown", "Hello");

      expect(posted()).toEqual([{ ...TITLE, type: VE_FIELD_EDIT_TYPE, value: "Hello" }]);
    });

    describe("a cancelled edit", () => {
      it("of text posts nothing when none of its values was posted", () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Hello");

        edit.cancel();
        vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

        expect(postToAdmin).not.toHaveBeenCalled();
        expect(statuses).toEqual(["unsaved", "saved"]);
      });

      it("of text posts the value it began with once one of its values was posted", () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Hello");
        vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

        edit.cancel();

        expect(posted().at(-1)).toEqual({ ...TITLE, type: VE_FIELD_EDIT_TYPE, value: "Shown" });
      });

      it("of rich text posts the state it began with, and then that it ended, though no state was posted", () => {
        const edit = beginRichTextEdit(BODY, STATE);
        edit.change(CHANGED_STATE);

        edit.cancel();

        expect(posted()).toEqual([
          { ...BODY, state: STATE, type: VE_RICH_TEXT_EDIT_TYPE },
          { ...BODY, type: VE_RICH_TEXT_EDIT_ENDED_TYPE },
        ]);
      });

      it("of rich text that changed nothing posts only that it ended", () => {
        beginRichTextEdit(BODY, STATE).cancel();

        expect(posted()).toEqual([{ ...BODY, type: VE_RICH_TEXT_EDIT_ENDED_TYPE }]);
      });
    });

    it("says an edit the form refused is not saved, and posts it again when asked", () => {
      beginEdit(TITLE, "Shown").change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      refusedByTheForm(TITLE);
      transport.retry();

      expect(statuses).toEqual(["unsaved", "in-form", "failed", "in-form"]);
      expect(postToAdmin).toHaveBeenCalledTimes(2);
    });

    it("gives a refusal of the form the reason the form gave", () => {
      beginEdit(TITLE, "Shown").change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      refusedByTheForm(TITLE, "not-editable");

      expect(refusals.at(-1)).toBe("not-editable");
    });

    it("keeps saying an edit the form refused is not saved when the admin saved the document", () => {
      beginEdit(TITLE, "").change("Title");
      beginEdit(LEAD, "").change("Lead");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      refusedByTheForm(TITLE);

      savedInTheAdmin(TITLE);

      expect(statuses.at(-1)).toBe("failed");
    });

    it("says nothing about a save of the admin while the form holds no edit of the page", () => {
      savedInTheAdmin(TITLE);

      expect(statuses).toEqual([]);
    });

    it("says the edits are saved when the admin saved the document", () => {
      beginEdit(TITLE, "Shown").change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      savedInTheAdmin({ ...TITLE, locale: "en" });

      expect(statuses).toEqual(["unsaved", "in-form", "saved"]);
    });

    it("stays unsaved when the admin saved another document", () => {
      beginEdit(TITLE, "Shown").change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      savedInTheAdmin({ ...TITLE, docId: "2" });

      expect(statuses).toEqual(["unsaved", "in-form"]);
    });

    it("keeps saying changes are unsaved after a save of the admin while the editor still types", () => {
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      edit.change("Hello world");

      savedInTheAdmin({});

      expect(statuses.at(-1)).toBe("unsaved");
    });

    it("counts a save that names no document as a save of every edit", () => {
      beginEdit(TITLE, "Shown").change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      savedInTheAdmin({});

      expect(statuses).toEqual(["unsaved", "in-form", "saved"]);
    });

    it("ignores a refusal of an edit it did not post", () => {
      refusedByTheForm(TITLE);

      expect(statuses).toEqual([]);
    });

    it("counts an edit the form holds as unsaved until the admin saved its document", () => {
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      expect(edit.isUnsaved()).toBe(true);

      savedInTheAdmin(TITLE);

      expect(edit.isUnsaved()).toBe(false);
    });

    it("says the value is unsaved while it waits, and in the form once the form holds it", () => {
      beginEdit(TITLE, "Shown").change("Hello");
      expect(statuses).toEqual(["unsaved"]);

      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      expect(statuses).toEqual(["unsaved", "in-form"]);
    });

    it("keeps an edit the form holds when another edit ends, so a refusal of the form still fails it", () => {
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Hello");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      const lead = beginEdit(LEAD, "Shown");
      lead.change("Lead");
      lead.cancel();

      expect(edit.isUnsaved()).toBe(true);
      refusedByTheForm(TITLE, "not-editable");

      expect(statuses.at(-1)).toBe("failed");
      expect(refusals.at(-1)).toBe("not-editable");
    });

    it("keeps a pick the form holds when another edit ends, so the status says saved only once the admin saved it", () => {
      transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
      const lead = beginEdit(LEAD, "Shown");
      lead.change("Lead");
      lead.cancel();

      expect(statuses).toEqual(["in-form", "unsaved"]);

      savedInTheAdmin(TITLE);

      expect(statuses).toEqual(["in-form", "unsaved", "saved"]);
    });

    describe("an edit that ends with the value it began with", () => {
      it("is no longer in the form once a value of it went to the form", () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Shown Z");
        vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
        edit.change("Shown");

        edit.end();

        expect(posted().at(-1)).toEqual({ ...TITLE, type: VE_FIELD_EDIT_TYPE, value: "Shown" });
        expect(edit.isUnsaved()).toBe(false);
        expect(statuses.at(-1)).toBe("saved");
      });

      it("is no longer in the form when it went back before any value of it went to the form", () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Shown Z");
        edit.change("Shown");

        edit.end();

        expect(edit.isUnsaved()).toBe(false);
        expect(statuses.at(-1)).toBe("saved");
      });

      it("of rich text is no longer in the form", () => {
        const edit = beginRichTextEdit(BODY, STATE);
        edit.change(CHANGED_STATE);
        vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
        edit.change(STATE);

        edit.end();

        expect(edit.isUnsaved()).toBe(false);
        expect(statuses.at(-1)).toBe("saved");
      });

      it("stays in the form once the admin saved one of its values, until the admin saves again", () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Shown Z");
        vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
        savedInTheAdmin(TITLE);
        edit.change("Shown");

        edit.end();

        expect(statuses.at(-1)).toBe("in-form");

        savedInTheAdmin(TITLE);

        expect(statuses.at(-1)).toBe("saved");
      });
    });

    it("keeps an edit that ends with another value than it began with in the form", () => {
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Shown Z");
      edit.change("Shown");
      edit.change("Shown Y");

      edit.end();

      expect(edit.isUnsaved()).toBe(true);
      expect(statuses.at(-1)).toBe("in-form");
    });

    describe("an image", () => {
      it("is picked in the drawer of the admin that frames the page", () => {
        const image = pageImage();

        expect(transport.beginImageEdit(IMAGE, image).pickInTheDrawer()).toBe(true);

        expect(posted()).toEqual([{ ...IMAGE, type: VE_PICK_MEDIA_TYPE }]);
        expect(statuses).toEqual([]);
      });

      it("picked in the drawer is shown and counted unsaved until the admin saved its document", () => {
        const image = pageImage();
        transport.beginImageEdit(IMAGE, image).pickInTheDrawer();

        postFromAdmin({ ...IMAGE, type: VE_MEDIA_PICKED_TYPE, url: LIGHTHOUSE.url, width: 640 });

        expect(image.show).toHaveBeenCalledWith({ url: LIGHTHOUSE.url, width: 640 });
        expect(statuses).toEqual(["in-form"]);

        savedInTheAdmin(TITLE);

        expect(statuses).toEqual(["in-form", "saved"]);
      });

      it("picked while text waits to be posted leaves the status unsaved", () => {
        beginEdit(TITLE, "Shown").change("Hello");
        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();

        postFromAdmin({ ...IMAGE, type: VE_MEDIA_PICKED_TYPE, url: LIGHTHOUSE.url, width: 640 });

        expect(statuses).toEqual(["unsaved", "unsaved"]);
      });

      it("refused by the drawer opens the field and holds no failure", () => {
        const image = pageImage();
        transport.beginImageEdit(IMAGE, image).pickInTheDrawer();

        refusedByTheForm(IMAGE, "not-editable");
        transport.retry();

        expect(image.openField).toHaveBeenCalledTimes(1);
        expect(statuses).toEqual([]);
        expect(picks()).toHaveLength(1);
      });

      it("is asked of the drawer once per field while its pick is open", () => {
        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();

        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();

        expect(picks()).toHaveLength(1);
      });

      it("is asked of the drawer again once the pick was cancelled", () => {
        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();
        postFromAdmin({ ...IMAGE, type: VE_MEDIA_PICK_CANCELLED_TYPE });

        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();

        expect(picks()).toHaveLength(2);
      });

      it("is asked of the drawer again once the pick took too long", () => {
        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();
        vi.advanceTimersByTime(MEDIA_PICK_TIME_LIMIT_MS);

        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();

        expect(picks()).toHaveLength(2);
      });

      it.each([
        ["was cancelled", () => postFromAdmin({ ...IMAGE, type: VE_MEDIA_PICK_CANCELLED_TYPE })],
        ["took too long", () => vi.advanceTimersByTime(MEDIA_PICK_TIME_LIMIT_MS)],
      ])("releases the route of an image once its pick in the drawer %s", (_name, endThePick) => {
        const replacement = { postMessage: vi.fn() };
        transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer();

        endThePick();
        stubAdminWindow(replacement);

        expect(formOf(IMAGE)).toBe(replacement);
      });

      it("picked on the page is written by the admin and counted unsaved until the admin saved its document", () => {
        transport.beginImageEdit(IMAGE, pageImage("3")).use(LIGHTHOUSE);
        expect(statuses).toEqual(["in-form"]);

        savedInTheAdmin({ ...TITLE, docId: "2" });
        expect(statuses).toEqual(["in-form"]);

        savedInTheAdmin(TITLE);
        expect(statuses).toEqual(["in-form", "saved"]);
        expect(posted()).toEqual([{ ...IMAGE, mediaId: 9, type: VE_PICK_MEDIA_TYPE }]);
        expect(endpoints.posted).toEqual([]);
      });

      it("picked on the page and refused by the form is not saved, and asked for again on Retry", () => {
        const image = pageImage();
        transport.beginImageEdit(IMAGE, image).use(LIGHTHOUSE);

        refusedByTheForm(IMAGE, "not-editable");
        expect(statuses).toEqual(["in-form", "failed"]);
        expect(refusals.at(-1)).toBe("not-editable");
        expect(image.openField).toHaveBeenCalledTimes(1);

        transport.retry();

        expect(statuses.at(-1)).toBe("in-form");
        expect(picks()).toEqual([
          { ...IMAGE, mediaId: 9, type: VE_PICK_MEDIA_TYPE },
          { ...IMAGE, mediaId: 9, type: VE_PICK_MEDIA_TYPE },
        ]);
      });

      it("refused by the form is forgotten once the form holds a newer pick of the field", () => {
        transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
        refusedByTheForm(IMAGE);

        transport.beginImageEdit(IMAGE, pageImage()).use({ ...LIGHTHOUSE, id: 10 });
        transport.retry();

        expect(statuses.at(-1)).toBe("in-form");
        expect(picks().map((pick) => (pick as { mediaId: number }).mediaId)).toEqual([9, 10]);
      });
    });
  });

  describe("of a window the admin opened", () => {
    const admin = { closed: false, postMessage: vi.fn() };

    beforeEach(() => {
      admin.closed = false;
      admin.postMessage.mockClear();
      stubOpenerWindow(admin);
      start();
    });

    it("keeps an edit on the endpoint it began with once the admin told of a form", async () => {
      const edit = beginEdit(TITLE, "Shown");
      holdsAnyForm = true;

      edit.change("Hello");
      edit.end();
      await settle();

      expect(admin.postMessage).not.toHaveBeenCalled();
      expect(endpoints.posted).toHaveLength(1);
    });

    it("keeps the route of an edit while it runs", () => {
      beginEdit(TITLE, "Shown");

      holdsAnyForm = true;

      expect(formOf(TITLE)).toBeNull();
    });

    it("releases the route of an edit once it ended and its save is done", async () => {
      save(TITLE, "Shown", "Hello");
      holdsAnyForm = true;

      await settle();

      expect(formOf(TITLE)).toBe(admin);
    });

    it("keeps the route of an ended edit while its save failed, and releases it once Retry saves it", async () => {
      answerOnce(answerOf(false));
      save(TITLE, "Shown", "Hello");
      await settle();
      holdsAnyForm = true;
      expect(formOf(TITLE)).toBeNull();

      transport.retry();
      await settle();

      expect(admin.postMessage).not.toHaveBeenCalled();
      expect(formOf(TITLE)).toBe(admin);
    });

    it("sends an edit begun in the form to the endpoint once that window closed, naming the value the form was given", async () => {
      holdsAnyForm = true;
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Shown c");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      admin.closed = true;
      edit.change("Shown cd");
      edit.end();
      await settle();

      expect(admin.postMessage).toHaveBeenCalledTimes(1);
      expect(sentBodies()).toEqual([
        { ...TITLE, base: "Shown", sentBefore: "Shown c", value: "Shown cd" },
      ]);
      expect(statuses.at(-1)).toBe("saved");
    });

    it("names the value the form was given after the admin saved its document, once that window closed", async () => {
      holdsAnyForm = true;
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Shown c");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      postFromAdmin({ ...TITLE, type: VE_DOCUMENT_SAVED_TYPE }, { source: admin });

      admin.closed = true;
      edit.change("Shown cd");
      edit.end();
      await settle();

      expect(sentBodies()).toEqual([
        { ...TITLE, base: "Shown", sentBefore: "Shown c", value: "Shown cd" },
      ]);
    });

    it("forgets the value the form was given once the endpoint saved the field", async () => {
      holdsAnyForm = true;
      const edit = beginEdit(TITLE, "Shown");
      edit.change("Shown c");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      admin.closed = true;
      edit.change("Shown cd");
      edit.end();
      await settle();

      save(TITLE, "Other", "Other e");
      await settle();

      expect(sentBodies()[1]).not.toHaveProperty("sentBefore");
    });

    it("bases an edit on what it began from once an edit of the field went to the admin in between", async () => {
      answerOnce(storedAnswerOf("Typed"));
      save(TITLE, "Shown", " Typed ");
      await settle();

      holdsAnyForm = true;
      save(TITLE, "Typed", "Shown");
      holdsAnyForm = false;
      save(TITLE, "Shown", "Again");
      await settle();

      expect(admin.postMessage).toHaveBeenCalledTimes(1);
      expect(sentBodies().map(({ base }) => base)).toEqual(["Shown", "Shown"]);
    });

    it("keeps the route of an edit the form holds, so its Retry goes to the endpoint once that window was replaced", async () => {
      const replacement = { closed: false, postMessage: vi.fn() };
      holdsAnyForm = true;
      save(TITLE, "Shown", "Hello");
      postFromAdmin({ ...TITLE, type: VE_FIELD_EDIT_REFUSED_TYPE }, { source: admin });
      stubOpenerWindow(replacement);

      transport.retry();
      await settle();

      expect(replacement.postMessage).not.toHaveBeenCalled();
      expect(sentBodies()).toEqual([
        { ...TITLE, base: "Shown", sentBefore: "Hello", value: "Hello" },
      ]);
    });

    it("saves a pick the form refused through the endpoint on Retry once that window was replaced, even after the admin saved its document", async () => {
      const replacement = { closed: false, postMessage: vi.fn() };
      holdsAnyForm = true;
      transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
      postFromAdmin({ ...IMAGE, type: VE_FIELD_EDIT_REFUSED_TYPE }, { source: admin });
      postFromAdmin({ ...TITLE, type: VE_DOCUMENT_SAVED_TYPE }, { source: admin });
      stubOpenerWindow(replacement);

      transport.retry();
      await settle();

      expect(replacement.postMessage).not.toHaveBeenCalled();
      expect(sentBodies()).toEqual([{ ...IMAGE, value: "9" }]);
    });

    it("saves a picked image again through the endpoint on Retry once the admin told of a form", async () => {
      answerOnce(answerOf(false));
      transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
      await settle();
      holdsAnyForm = true;

      transport.retry();
      await settle();

      expect(admin.postMessage).not.toHaveBeenCalled();
      expect(endpoints.posted).toHaveLength(2);
      expect(statuses.at(-1)).toBe("saved");
    });

    it("asks no drawer of the admin that opened it, which the window covers", () => {
      holdsAnyForm = true;

      expect(transport.beginImageEdit(IMAGE, pageImage()).pickInTheDrawer()).toBe(false);
      expect(admin.postMessage).not.toHaveBeenCalled();
    });
  });

  describe("of a page on its own", () => {
    beforeEach(start);

    describe("the base of an edit", () => {
      const basesSent = () => sentBodies().map(({ base }) => base);

      it("is the value the edit began from for its first save", async () => {
        save(TITLE, "Shown", "Typed");
        await settle();

        expect(basesSent()).toEqual(["Shown"]);
      });

      it("is the value the field holds after the last save of the same edit", async () => {
        answerOnce(storedAnswerOf("Typed"));
        save(TITLE, "Shown", " Typed ");
        await settle();

        save(TITLE, "Shown", "Typed more");
        await settle();

        expect(basesSent()).toEqual(["Shown", "Typed"]);
      });

      it("is the value the field holds after the last save when an edit begins from what it sent", async () => {
        answerOnce(storedAnswerOf("Typed"));
        save(TITLE, "Shown", " Typed ");
        await settle();

        save(TITLE, " Typed ", "Again");
        await settle();

        expect(basesSent()).toEqual(["Shown", "Typed"]);
      });

      describe("of an edit begun from what an earlier edit of the field saved", () => {
        const storedAsSent = ({ body }: { body: unknown }) => {
          const { state, value } = body as Record<string, unknown>;
          return Promise.resolve(storedAnswerOf(state ?? value));
        };

        beforeEach(() => {
          endpoints.replyAlways(storedAsSent);
        });

        it("is the text the field holds after each save of it", async () => {
          save(TITLE, "Shown", "Shown T0");
          await settle();

          const edit = beginEdit(TITLE, "Shown T0");
          edit.change("Shown T0 T1");
          await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
          edit.change("Shown T0 T1 T2");
          await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
          edit.end();
          await settle();

          expect(basesSent()).toEqual(["Shown", "Shown T0", "Shown T0 T1"]);
        });

        it("is the rich text state the field holds after each save of it", async () => {
          const typed = editorState(paragraph(textNode("Hello T0")));
          const typedOn = editorState(paragraph(textNode("Hello T0 T1")));
          const madeBold = editorState(paragraph(textNode("Hello T0 T1", 1)));
          saveRichText(BODY, STATE, typed);
          await settle();

          const edit = beginRichTextEdit(BODY, typed);
          edit.change(typedOn);
          await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
          edit.change(madeBold);
          await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
          edit.end();
          await settle();

          expect(basesSent()).toEqual([STATE, typed, typedOn]);
        });
      });

      it("is the value an edit began from when it began from something this page did not save", async () => {
        save(TITLE, "Shown", "Typed");
        await settle();

        save(TITLE, "Rendered again", "Again");
        await settle();

        expect(basesSent()).toEqual(["Shown", "Rendered again"]);
      });

      it("is the value the edit sent when the endpoint answers no value", async () => {
        saveRichText(BODY, STATE, CHANGED_STATE);
        await settle();

        saveRichText(BODY, STATE, STATE);
        await settle();

        expect(basesSent()).toEqual([STATE, CHANGED_STATE]);
      });

      it("is the media id an image showed, and none when it showed none", async () => {
        transport.beginImageEdit(IMAGE, pageImage("3")).use(LIGHTHOUSE);
        await settle();
        transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
        await settle();

        expect(sentBodies()).toEqual([
          { ...IMAGE, base: "3", value: "9" },
          { ...IMAGE, value: "9" },
        ]);
      });
    });

    describe("of a document whose drafts do not autosave", () => {
      beforeEach(async () => {
        answerAlways(withoutAutosave());
        beginEdit(TITLE, "Shown").change("First");
        await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
      });

      afterEach(async () => {
        transport.leavePage();
        await settle();
      });

      it("saves nothing more on a pause, so every pause adds no version", async () => {
        beginEdit(TITLE, "Shown").change("Second");
        beginEdit(LEAD, "Shown").change("Lead");
        await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS * 10);

        expect(endpoints.posted).toHaveLength(1);
        expect(statuses.at(-1)).toBe("unsaved");
      });

      it("saves the latest value once when the edit ends", async () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Second");
        edit.change("Third");

        edit.end();
        await settle();

        expect(endpoints.posted).toHaveLength(2);
        expect(statuses.at(-1)).toBe("saved");
      });

      it("keeps saving on a pause the edits of another document", async () => {
        beginEdit({ ...TITLE, docId: "2" }, "Shown").change("Other");
        await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

        expect(endpoints.posted).toHaveLength(2);
      });
    });

    describe("a field changed elsewhere", () => {
      beforeEach(async () => {
        answerOnce(refusalOf("changed"));
        save(TITLE, "Shown", "Typed");
        await settle();
      });

      it("says so", () => {
        expect(statuses.at(-1)).toBe("failed");
        expect(refusals.at(-1)).toBe("changed");
      });

      it("keeps saying so and sends nothing more while the editor types on", async () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Typed on");
        await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

        expect(endpoints.posted).toHaveLength(1);
        expect(statuses.at(-1)).toBe("failed");
        expect(refusals.at(-1)).toBe("changed");
        expect(edit.isUnsaved()).toBe(true);
      });

      it("keeps other fields saving", async () => {
        save(LEAD, "", "Lead");
        await settle();

        expect(endpoints.posted).toHaveLength(2);
        expect(refusals.at(-1)).toBe("changed");
      });
    });

    it("counts an edit the endpoint refused as unsaved and tells no one that it was saved", async () => {
      answerOnce(answerOf(false));

      const edit = saveRichText(BODY, STATE, CHANGED_STATE);
      await settle();

      expect(edit.isUnsaved()).toBe(true);
      expect(onEdited).not.toHaveBeenCalled();
    });

    it("saves one edit after the other", async () => {
      const answers: ((answer: EndpointReply) => void)[] = [];
      endpoints.replyOnce(() => new Promise<EndpointReply>((resolve) => answers.push(resolve)));
      save(TITLE, "Shown", "First");
      await settle();
      save(TITLE, "Shown", "Second");
      await settle();
      expect(endpoints.posted).toHaveLength(1);

      answers[0]?.(answerOf(true));
      await settle();

      expect(endpoints.posted).toHaveLength(2);
    });

    it("starts every save at once when the page is left, without waiting for the one on the way", async () => {
      endpoints.replyOnce(() => new Promise<EndpointReply>(() => {}));
      save(TITLE, "Shown", "First");
      const body = beginRichTextEdit(BODY, STATE);
      body.hold(CHANGED_STATE);
      body.end();
      beginEdit(LEAD, "Shown").change("Lead");
      await settle();
      expect(endpoints.posted).toHaveLength(1);

      transport.leavePage();
      await settle();

      expect(sentBodies().map(({ key }) => key)).toEqual(["title", "body", "lead"]);
    });

    describe("a save of a field whose earlier save is still on the way when the page is left", () => {
      let answers: ((answer: EndpointReply) => void)[];
      let edit: FieldEdit<string>;

      beforeEach(async () => {
        answers = [];
        endpoints.replyAlways(() => new Promise<EndpointReply>((resolve) => answers.push(resolve)));
        save(TITLE, "Shown", "First");
        await settle();
        edit = beginEdit(TITLE, "Shown");
        edit.change("Second");
        transport.leavePage();
        await settle();
      });

      it("is sent at once and names the value of the earlier one, which may land first", () => {
        expect(sentBodies()).toEqual([
          { ...TITLE, base: "Shown", value: "First" },
          { ...TITLE, base: "Shown", sentBefore: "First", value: "Second" },
        ]);
      });

      it("decides the status alone, whatever the earlier one is answered", async () => {
        answers[1]?.(answerOf(true));
        await settle();
        answers[0]?.(refusalOf("changed"));
        await settle();

        expect(statuses.at(-1)).toBe("saved");
        expect(edit.isUnsaved()).toBe(false);
      });
    });

    it("skips a save that a newer save of the same field replaced before its turn came", async () => {
      const answers: ((answer: EndpointReply) => void)[] = [];
      endpoints.replyAlways(() => new Promise<EndpointReply>((resolve) => answers.push(resolve)));
      save(LEAD, "Shown", "Lead");
      save(TITLE, "Shown", "First");
      save(TITLE, "Shown", "Second");
      await settle();

      answers[0]?.(answerOf(true));
      await settle();
      answers[1]?.(answerOf(true));
      await settle();

      expect(sentBodies().map(({ value }) => value)).toEqual(["Lead", "Second"]);
      expect(statuses.at(-1)).toBe("saved");
    });

    it("saves one edit after the other again once the page is shown after it was left", async () => {
      endpoints.replyAlways(() => new Promise<EndpointReply>(() => {}));
      beginEdit(TITLE, "Shown").change("First");
      transport.leavePage();
      await settle();

      save(TITLE, "Shown", "Second");
      await settle();

      expect(endpoints.posted).toHaveLength(1);
    });

    it("says the edits are saved only once nothing waits and nothing is on the way", async () => {
      const answers: ((answer: EndpointReply) => void)[] = [];
      endpoints.replyAlways(() => new Promise<EndpointReply>((resolve) => answers.push(resolve)));
      transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
      beginEdit(TITLE, "Shown").change("Hello");
      await settle();

      answers[0]?.(answerOf(true));
      await settle();
      expect(statuses.at(-1)).toBe("unsaved");

      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
      expect(statuses.at(-1)).toBe("saving");

      answers[1]?.(answerOf(true));
      await settle();
      expect(statuses.at(-1)).toBe("saved");
    });

    it("keeps saying it saves while a later save is still on the way", async () => {
      const answers: ((answer: EndpointReply) => void)[] = [];
      endpoints.replyAlways(() => new Promise<EndpointReply>((resolve) => answers.push(resolve)));
      transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
      save(TITLE, "Shown", "Hello");
      await settle();

      answers[0]?.(answerOf(true));
      await settle();
      expect(statuses).not.toContain("saved");

      answers[1]?.(answerOf(true));
      await settle();
      expect(statuses.at(-1)).toBe("saved");
    });

    it.each([
      ["refuses the edit", () => Promise.resolve(answerOf(false))],
      ["answers an error", () => Promise.resolve(answerOf(true, false))],
    ])("says the value is not saved when the endpoint %s", async (_name, answer) => {
      endpoints.replyOnce(answer);
      beginEdit(TITLE, "Shown").change("Hello");

      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      expect(statuses).toEqual(["unsaved", "saving", "failed"]);
    });

    it("sends the edit that failed again when asked to", async () => {
      answerOnce(answerOf(false));
      beginEdit(TITLE, "Shown").change("Hello");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      transport.retry();
      await settle();

      expect(endpoints.posted).toHaveLength(2);
      expect(statuses.at(-1)).toBe("saved");
    });

    it("keeps saying an edit is not saved while another field saves", async () => {
      answerOnce(answerOf(false));
      beginEdit(TITLE, "Shown").change("Title");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      beginEdit(LEAD, "Shown").change("Lead");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      expect(statuses.at(-1)).toBe("failed");
    });

    it("keeps saying an edit is not saved while the editor types in another field", async () => {
      answerOnce(refusalOf("locked"));
      beginEdit(TITLE, "Shown").change("Title");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      beginEdit(LEAD, "Shown").change("Lead");

      expect(statuses.at(-1)).toBe("failed");
      expect(refusals.at(-1)).toBe("locked");
    });

    it("says changes are unsaved as soon as the editor types in the field that failed", async () => {
      answerOnce(answerOf(false));
      const edit = beginEdit(TITLE, "Shown");
      edit.change("First");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      edit.change("Second");

      expect(statuses.at(-1)).toBe("unsaved");
      expect(refusals.at(-1)).toBeUndefined();
    });

    it.each(["locked", "no-drafts", "not-editable", "signed-out", "failed"])(
      "tells why the endpoint refused an edit: %s",
      async (reason) => {
        answerOnce(refusalOf(reason));

        save(TITLE, "Shown", "Hello");
        await settle();

        expect(statuses.at(-1)).toBe("failed");
        expect(refusals.at(-1)).toBe(reason);
      }
    );

    it.each([
      ["a reason it does not know", () => Promise.resolve(refusalOf("on-fire"))],
      ["no reason", () => Promise.resolve(answerOf(false))],
    ])("says no more than that the edit is not saved for %s", async (_name, answer) => {
      endpoints.replyOnce(answer);

      save(TITLE, "Shown", "Hello");
      await settle();

      expect(statuses.at(-1)).toBe("failed");
      expect(refusals.at(-1)).toBe("failed");
    });

    describe("a cancelled edit", () => {
      it("saves nothing when none of its values was sent", async () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Dropped");

        edit.cancel();
        await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

        expect(endpoints.posted).toEqual([]);
        expect(statuses).toEqual(["unsaved", "saved"]);
      });

      it("saves the value it began with once one of its values was sent", async () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Delivered");
        await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

        edit.cancel();
        await settle();

        expect(sentBodies()).toEqual([
          { ...TITLE, base: "Shown", value: "Delivered" },
          { ...TITLE, base: "Delivered", value: "Shown" },
        ]);
      });

      it("of rich text drops a state it holds without saving it", async () => {
        const edit = beginRichTextEdit(BODY, STATE);
        edit.hold(CHANGED_STATE);

        edit.cancel();
        await settle();

        expect(endpoints.posted).toEqual([]);
        expect(statuses).toEqual(["unsaved", "saved"]);
        expect(edit.isUnsaved()).toBe(false);
      });

      it("of rich text saves the state it began with once one of its states was sent", async () => {
        const edit = beginRichTextEdit(BODY, STATE);
        edit.change(CHANGED_STATE);
        await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
        edit.hold(editorState(paragraph(textNode("Hello world!"))));

        edit.cancel();
        await settle();

        expect(sentBodies().map(({ state }) => state)).toEqual([CHANGED_STATE, STATE]);
      });
    });

    it("sends every edit that failed again", async () => {
      answerAlways(answerOf(false));
      beginEdit(TITLE, "Shown").change("Title");
      beginEdit(LEAD, "Shown").change("Lead");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
      endpoints.posted.splice(0);
      answerAlways(answerOf(true));

      transport.retry();
      await settle();

      expect(endpoints.posted).toHaveLength(2);
      expect(statuses.at(-1)).toBe("saved");
    });

    it("forgets a failure of a field once a newer edit of it saves", async () => {
      answerOnce(answerOf(false));
      const edit = beginEdit(TITLE, "Shown");
      edit.change("First");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      edit.change("Second");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      expect(statuses.at(-1)).toBe("saved");
    });

    it("has nothing to send again after a save", async () => {
      beginEdit(TITLE, "Shown").change("Hello");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      transport.retry();
      await settle();

      expect(endpoints.posted).toHaveLength(1);
    });

    it("holds a rich text state unsaved for as long as it takes, and saves it when the edit ends", async () => {
      const edit = beginRichTextEdit(BODY, STATE);
      edit.hold(CHANGED_STATE);
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS * 10);

      expect(endpoints.posted).toEqual([]);
      expect(statuses).toEqual(["unsaved"]);
      expect(edit.isUnsaved()).toBe(true);

      edit.end();
      await settle();

      expect(endpoints.posted).toHaveLength(1);
      expect(statuses.at(-1)).toBe("saved");
      expect(edit.isUnsaved()).toBe(false);
    });

    it("keeps saying that changes are unsaved when it drops one edit while another waits", () => {
      beginEdit(TITLE, "Shown").change("Hello");
      const body = beginRichTextEdit(BODY, STATE);
      body.hold(CHANGED_STATE);

      body.cancel();

      expect(statuses.at(-1)).toBe("unsaved");
    });

    it("saves a picked image at once and leaves the waiting edits waiting", async () => {
      beginEdit(TITLE, "Shown").change("Hello");

      transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
      await settle();

      expect(sentBodies()).toEqual([{ ...IMAGE, value: "9" }]);

      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
      expect(endpoints.posted).toHaveLength(2);
    });

    it("shows a picked image at once, puts the shown one back when its save fails, and shows it again when Retry saves it", async () => {
      answerOnce(answerOf(false));
      const image = pageImage("3");

      transport.beginImageEdit(IMAGE, image).use(LIGHTHOUSE);
      expect(image.show).toHaveBeenCalledWith(LIGHTHOUSE);
      await settle();
      expect(image.putBack).toHaveBeenCalledTimes(1);

      transport.retry();
      await settle();

      expect(image.show).toHaveBeenCalledTimes(2);
      expect(image.putBack).toHaveBeenCalledTimes(1);
    });

    describe("the edits of a field while another field ends its edit", () => {
      it("keep a failed edit, which the status still names and Retry saves", async () => {
        answerOnce(refusalOf("locked"));
        save(TITLE, "Shown", "Title");
        await settle();

        save(LEAD, "Shown", "Lead");
        await settle();

        expect(statuses.at(-1)).toBe("failed");
        expect(refusals.at(-1)).toBe("locked");

        transport.retry();
        await settle();

        expect(sentBodies().map(({ key }) => key)).toEqual(["title", "lead", "title"]);
        expect(statuses.at(-1)).toBe("saved");
      });

      it("keep a save on the way unsaved, and never say saved before it lands", async () => {
        endpoints.replyOnce(() => new Promise<EndpointReply>(() => {}));
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Title");
        edit.end();
        await settle();

        const lead = beginEdit(LEAD, "Shown");
        lead.change("Lead");
        lead.cancel();

        expect(edit.isUnsaved()).toBe(true);
        expect(statuses).not.toContain("saved");
      });

      it("keep a waiting edit, which is saved when its edit ends", async () => {
        const edit = beginEdit(TITLE, "Shown");
        edit.change("Title");
        const lead = beginEdit(LEAD, "Shown");
        lead.change("Lead");
        lead.cancel();

        expect(edit.isUnsaved()).toBe(true);
        edit.end();
        await settle();

        expect(sentBodies()).toEqual([{ ...TITLE, base: "Shown", value: "Title" }]);
      });
    });

    it("sends what is waiting when it is disposed and reports nothing after", async () => {
      beginEdit(TITLE, "Shown").change("Hello");

      transport.dispose();
      await settle();

      expect(endpoints.posted).toHaveLength(1);
      expect(statuses).toEqual(["unsaved"]);
    });
  });

  describe("of a page on its own, through the fetch of the page", () => {
    let fetchEndpoint: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      fetchEndpoint = vi.fn(() => Promise.resolve(savedResponse()));
      vi.stubGlobal("fetch", fetchEndpoint);
      start({ throughFetch: true });
    });

    it("posts the value to the endpoint with the session of the editor", async () => {
      beginEdit({ ...TITLE, locale: "en" }, "Shown").change("Hello");

      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      expect(fetchEndpoint).toHaveBeenCalledWith(`${PAYLOAD_API}/visual-editing/field-edit`, {
        body: JSON.stringify({ ...TITLE, locale: "en", base: "Shown", value: "Hello" }),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        method: "POST",
      });
      expect(statuses).toEqual(["unsaved", "saving", "saved"]);
    });

    it("posts an edited rich text state to the same endpoint and says when it is saved", async () => {
      const edit = beginRichTextEdit(BODY, STATE);
      edit.change(CHANGED_STATE);
      expect(edit.isUnsaved()).toBe(true);
      expect(edit.goesToTheAdmin()).toBe(false);

      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      const [url, init] = fetchEndpoint.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`${PAYLOAD_API}/visual-editing/field-edit`);
      expect(JSON.parse(init.body as string)).toEqual({
        ...BODY,
        base: STATE,
        state: CHANGED_STATE,
      });
      expect(init.keepalive).toBe(true);
      expect(onEdited).toHaveBeenCalledTimes(1);
      expect(edit.isUnsaved()).toBe(false);
    });

    it("does not ask the browser to keep a request alive that is too long for it", async () => {
      const long = editorState(paragraph(textNode("a".repeat(KEEPALIVE_BODY_LIMIT))));

      saveRichText(BODY, STATE, long);
      await settle();

      const [, init] = fetchEndpoint.mock.calls[0] as [string, RequestInit];
      expect(init.keepalive).toBe(false);
    });

    it("measures the body in bytes, as the browser does, before it asks to keep a request alive", async () => {
      const cyrillic = editorState(paragraph(textNode("я".repeat(KEEPALIVE_BODY_LIMIT / 2))));

      saveRichText(BODY, STATE, cyrillic);
      await settle();

      const [, init] = fetchEndpoint.mock.calls[0] as [string, RequestInit];
      expect(init.keepalive).toBe(false);
    });

    it("says the value is not saved when the endpoint cannot be reached", async () => {
      fetchEndpoint.mockImplementationOnce(() => Promise.reject(new Error("offline")));
      beginEdit(TITLE, "Shown").change("Hello");

      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      expect(statuses).toEqual(["unsaved", "saving", "failed"]);
    });

    it("says no more than that the edit is not saved for no answer", async () => {
      fetchEndpoint.mockImplementationOnce(() => Promise.reject(new Error("offline")));

      save(TITLE, "Shown", "Hello");
      await settle();

      expect(statuses.at(-1)).toBe("failed");
      expect(refusals.at(-1)).toBe("failed");
    });
  });

  describe("of a window the admin opened that told which forms are open", () => {
    const HEADER_LABEL = {
      collectionSlug: "header",
      docId: "3",
      key: "nav.row-1.label",
      kind: "collection",
    } as const;

    const admin = { closed: false, postMessage: vi.fn() };

    const fromTheAdmin = (message: object) => postFromAdmin(message, { source: admin });

    const endpointRequests = () =>
      admin.postMessage.mock.calls
        .map(([message]) => message as { type: string; requestId?: string })
        .filter(({ type }) => type === VE_ENDPOINT_REQUEST_TYPE);

    const answerTheRequest = (index: number, answer: object) =>
      fromTheAdmin({
        answer,
        ok: true,
        requestId: endpointRequests()[index]?.requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      });

    const editTheHeader = async () => {
      const header = beginEdit(HEADER_LABEL, "Docs");
      header.change("Guides");
      header.end();
      await settle();
      answerTheRequest(0, { saved: true });
      await settle();
    };

    let forms: ReturnType<typeof createAdminForms>;

    beforeEach(() => {
      admin.closed = false;
      admin.postMessage.mockClear();
      stubOpenerWindow(admin);
      forms = createAdminForms(window, () => ctx.adminOrigin);
      start({ adminForms: forms });
      fromTheAdmin({
        open: [TITLE],
        takesEdits: { ...TITLE, locale: undefined },
        type: VE_OPEN_FORMS_TYPE,
      });
    });

    afterEach(() => {
      forms.dispose();
    });

    it("says an edit undone with Escape is no longer in the form, once its value went to the form", async () => {
      const edit = beginEdit(TITLE, "Good to know");
      edit.change("Good to know x");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);

      edit.cancel();

      expect(edit.isUnsaved()).toBe(false);
      expect(statuses.at(-1)).toBe("saved");

      await editTheHeader();

      expect(statuses.at(-1)).toBe("saved");
    });

    it("says a rich text edit undone with Escape is no longer in the form, though none of its states went to the form", async () => {
      const edit = beginRichTextEdit(BODY, STATE);
      edit.change(CHANGED_STATE);

      edit.cancel();

      expect(edit.isUnsaved()).toBe(false);

      await editTheHeader();

      expect(statuses.at(-1)).toBe("saved");
    });

    it("keeps an edit undone with Escape in the form once the admin saved one of its values, until the admin saves again", async () => {
      const edit = beginEdit(TITLE, "Good to know");
      edit.change("Good to know x");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      fromTheAdmin({ ...TITLE, type: VE_DOCUMENT_SAVED_TYPE });

      edit.cancel();

      expect(statuses.at(-1)).toBe("in-form");

      fromTheAdmin({ ...TITLE, type: VE_DOCUMENT_SAVED_TYPE });

      expect(statuses.at(-1)).toBe("saved");
    });

    it("keeps an earlier edit of the field in the form when a later edit of it is undone with Escape", () => {
      const earlier = beginEdit(TITLE, "Good to know");
      earlier.change("Good to know x");
      earlier.end();

      const later = beginEdit(TITLE, "Good to know x");
      later.change("Good to know xy");
      vi.advanceTimersByTime(EDIT_SEND_PAUSE_MS);
      later.cancel();

      expect(later.isUnsaved()).toBe(true);
      expect(statuses.at(-1)).toBe("in-form");
    });
  });

  describe("of a page next to an admin that told which forms are open", () => {
    const HEADER_LABEL = {
      collectionSlug: "header",
      docId: "3",
      key: "nav.row-1.label",
      kind: "collection",
    } as const;

    const postToAdmin = vi.fn();

    type Posted = { type: string; requestId?: string; path?: string; body?: unknown };

    const posted = () => postToAdmin.mock.calls.map(([message]) => message as Posted);

    const endpointRequests = () => posted().filter(({ type }) => type === VE_ENDPOINT_REQUEST_TYPE);

    const answerTheRequest = (index: number, answer: object, ok = true) =>
      postFromAdmin({
        answer,
        ok,
        requestId: endpointRequests()[index]?.requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      });

    let forms: ReturnType<typeof createAdminForms>;

    beforeEach(() => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
      forms = createAdminForms(window, () => ctx.adminOrigin);
      start({ adminForms: forms });
      postFromAdmin({
        open: [TITLE],
        takesEdits: { ...TITLE, locale: undefined },
        type: VE_OPEN_FORMS_TYPE,
      });
    });

    afterEach(() => {
      forms.dispose();
    });

    it("saves an edit of a document no form takes through the endpoint the admin calls, never as an edit of the form", async () => {
      const edit = beginEdit(HEADER_LABEL, "Docs");
      edit.change("Guides");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

      expect(posted().map(({ type }) => type)).toEqual([VE_ENDPOINT_REQUEST_TYPE]);
      expect(endpointRequests()[0]).toMatchObject({
        body: { ...HEADER_LABEL, base: "Docs", value: "Guides" },
        path: VE_FIELD_EDIT_PATH,
      });
      expect(endpoints.posted).toEqual([]);

      answerTheRequest(0, { saved: true });
      await settle();

      expect(statuses.at(-1)).toBe("saved");
    });

    it("leaves the refresh after a save through the admin to Payload, which the admin tells of it, so the page refreshes once", async () => {
      const edit = beginEdit(HEADER_LABEL, "Docs");
      edit.change("Guides");
      edit.end();
      await settle();

      answerTheRequest(0, { saved: true });
      await settle();

      expect(statuses.at(-1)).toBe("saved");
      expect(onEdited).not.toHaveBeenCalled();
    });

    it("tells the admin which document it wrote once a save through it landed, so the admin reports it to Payload", async () => {
      const edit = beginEdit({ ...HEADER_LABEL, locale: "en" }, "Docs");
      edit.change("Guides");
      edit.end();
      await settle();
      expect(posted().map(({ type }) => type)).toEqual([VE_ENDPOINT_REQUEST_TYPE]);

      answerTheRequest(0, { saved: true });
      await settle();

      expect(posted().at(-1)).toEqual({
        collectionSlug: "header",
        docId: "3",
        kind: "collection",
        locale: "en",
        type: VE_DOCUMENT_WRITTEN_TYPE,
      });
    });

    it("tells the admin of nothing written when the endpoint refused the save", async () => {
      const edit = beginEdit(HEADER_LABEL, "Docs");
      edit.change("Guides");
      edit.end();
      await settle();

      answerTheRequest(0, { reason: "locked", saved: false }, false);
      await settle();

      expect(posted().map(({ type }) => type)).toEqual([VE_ENDPOINT_REQUEST_TYPE]);
    });

    it("keeps the status of edits the form holds while a save of another document lands", async () => {
      beginEdit(TITLE, "Title").change("New title");
      await vi.advanceTimersByTimeAsync(EDIT_SEND_PAUSE_MS);
      const edit = beginEdit(HEADER_LABEL, "Docs");
      edit.change("Guides");
      edit.end();
      await settle();

      answerTheRequest(0, { saved: true });
      await settle();

      expect(posted()[0]).toMatchObject({ type: VE_FIELD_EDIT_TYPE, value: "New title" });
      expect(statuses.at(-1)).toBe("in-form");
    });

    it("shows a refusal of the endpoint with its reason", async () => {
      const edit = beginEdit(HEADER_LABEL, "Docs");
      edit.change("Guides");
      edit.end();
      await settle();

      answerTheRequest(0, { reason: "no-drafts", saved: false }, false);
      await settle();

      expect(statuses.at(-1)).toBe("failed");
      expect(refusals.at(-1)).toBe("no-drafts");
    });

    it("saves the latest value of a document whose drafts do not autosave only when the edit ends", async () => {
      const edit = beginEdit(HEADER_LABEL, "Docs");
      edit.change("G");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);
      answerTheRequest(0, { autosave: false, saved: true });
      await settle();

      edit.change("Guides");
      await vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS * 2);
      expect(endpointRequests()).toHaveLength(1);

      edit.end();
      await settle();

      expect(endpointRequests()).toHaveLength(2);
      expect(endpointRequests()[1]?.body).toMatchObject({ value: "Guides" });
    });

    it("keeps calling the endpoint through the admin for an edit begun so when the admin tells that a form of its document opened", async () => {
      const edit = beginEdit(HEADER_LABEL, "Docs");
      postFromAdmin({
        open: [HEADER_LABEL],
        takesEdits: { ...HEADER_LABEL, key: undefined },
        type: VE_OPEN_FORMS_TYPE,
      });

      edit.change("Guides");
      edit.end();
      await settle();

      expect(posted().map(({ type }) => type)).toEqual([VE_ENDPOINT_REQUEST_TYPE]);
    });

    it("shows a picked image again when Retry saves it through the endpoint after a pick of the form was asked again", async () => {
      const LOGO = { ...HEADER_LABEL, key: "logo" };
      const logo = pageImage();
      transport.beginImageEdit(IMAGE, pageImage()).use(LIGHTHOUSE);
      postFromAdmin({ ...IMAGE, type: VE_FIELD_EDIT_REFUSED_TYPE });
      transport.beginImageEdit(LOGO, logo).use(LIGHTHOUSE);
      await settle();
      answerTheRequest(0, { reason: "locked", saved: false }, false);
      await settle();
      expect(logo.putBack).toHaveBeenCalledTimes(1);

      transport.retry();
      await settle();
      answerTheRequest(1, { saved: true });
      await settle();

      expect(logo.show).toHaveBeenCalledTimes(2);
    });
  });
});
