import type { Payload, PayloadRequest } from "payload";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { DraftField } from "../../src/server/fieldEdit/draftField";
import type { VeEditedField } from "../../src/shared/protocol";

import {
  DOCUMENT_NOT_UPDATABLE,
  draftFieldEndpoint,
  FIELD_CHANGED_SINCE_SHOWN,
  FIELD_NOT_EDITABLE,
} from "../../src/server/fieldEdit/draftField";
import { readEditedField } from "../../src/shared/fieldEdit";

import { endpointOf } from "../support/accessPolicy";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";

const SITE = "https://site.example";
const SHOWN_TITLE = "Shown";

type Answered = { asked: VeEditedField; autosave: boolean; shown: unknown };

type User = NonNullable<PayloadRequest["user"]>;

type Site = { payload: Payload; editor: User; pageId: string };

const requestOf = (
  { editor, payload }: Site,
  body: unknown,
  { contentType = "application/json", user = editor as User | null } = {}
): PayloadRequest =>
  ({
    body: Response.json(body).body,
    headers: new Headers({ "Content-Type": contentType, Origin: SITE }),
    payload,
    user,
  }) as PayloadRequest;

const endpointAnswering = (
  answer: (field: DraftField, asked: VeEditedField) => Promise<object>,
  inTurnPerDocument = false
) =>
  draftFieldEndpoint({
    answer,
    inTurnPerDocument,
    path: "/visual-editing/draft-field",
    readAsked: readEditedField,
    refusedAnswer: { saved: false },
  });

const answeringWhatItWasGiven = () =>
  endpointAnswering(
    async ({ autosave, shown }, asked): Promise<Answered> => ({
      asked,
      autosave,
      shown,
    })
  );

const handled = async (register: ReturnType<typeof endpointAnswering>, req: PayloadRequest) => {
  const endpoint = await endpointOf(register);
  const response = await endpoint.handler(req);
  return { body: await response.json(), response, status: response.status };
};

const phasesOf = (response: Response) =>
  (response.headers.get("Server-Timing") ?? "")
    .split(", ")
    .map((entry) => entry.match(/^([a-z]+);dur=\d+(\.\d+)?$/u)?.[1]);

describe("an endpoint of a draft field", () => {
  let site: Site;
  let PAGE: VeEditedField;

  beforeAll(async () => {
    const payload = await startRealPayload({
      autosave: true,
      cors: [SITE],
      name: "draft-field",
      plugin: { inlineEditing: true, instantPreview: true },
    });
    const { user } = await payload.auth({ headers: await signIn(payload, EDITOR) });
    const page = await payload.create({
      collection: "pages",
      data: { title: SHOWN_TITLE },
      draft: true,
      locale: "en",
    });
    site = { editor: user as User, pageId: String(page.id), payload };
    PAGE = {
      collectionSlug: "pages",
      docId: site.pageId,
      key: "title",
      kind: "collection",
      locale: "en",
    };
  }, START_TIMEOUT_MS);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await site.payload.destroy();
  });

  describe("tells what an answer is made of", () => {
    it("in a Server-Timing header of the phases and their durations, and nothing else", async () => {
      const { response } = await handled(answeringWhatItWasGiven(), requestOf(site, PAGE));

      expect(phasesOf(response)).toEqual(["read", "answer", "total"]);
    });

    it("also on a refusal", async () => {
      const { response } = await handled(
        answeringWhatItWasGiven(),
        requestOf(site, { ...PAGE, collectionSlug: "authors" })
      );

      expect(phasesOf(response)).toEqual(["read", "total"]);
    });
  });

  describe("refuses with a status and a reason of the one vocabulary", () => {
    it("a request without a user, before it reads the body", async () => {
      const req = requestOf(site, PAGE, { user: null });
      const findByID = vi.spyOn(site.payload, "findByID");

      expect(await handled(answeringWhatItWasGiven(), req)).toMatchObject({
        body: { error: "Unauthorized" },
        status: 401,
      });
      expect(req.body?.locked).toBe(false);
      expect(findByID).not.toHaveBeenCalled();
    });

    it("a body sent as another type than JSON, before it reads the body", async () => {
      const req = requestOf(site, PAGE, { contentType: "text/plain" });

      expect(await handled(answeringWhatItWasGiven(), req)).toMatchObject({ status: 415 });
      expect(req.body?.locked).toBe(false);
    });

    it.each([
      ["a body that names no field", "application/json", { key: undefined }],
      ["a body that names no document", "application/json", { collectionSlug: undefined }],
    ])("%s", async (_name, contentType, overrides) => {
      const body = { ...PAGE, ...overrides };

      expect(
        await handled(answeringWhatItWasGiven(), requestOf(site, body, { contentType }))
      ).toMatchObject({ body: { reason: "unreadable", saved: false }, status: 400 });
    });

    it.each([
      ["a locale the project does not have", "fr"],
      ["no locale in a project with locales", undefined],
    ])("%s", async (_name, locale) => {
      const body = { ...PAGE, locale };

      expect(await handled(answeringWhatItWasGiven(), requestOf(site, body))).toMatchObject({
        body: { reason: "failed", saved: false },
        status: 400,
      });
    });

    it.each([
      ["a collection the config does not have", { collectionSlug: "missing" }, 404, "not-editable"],
      [
        "a global the config does not have",
        { collectionSlug: "missing", docId: undefined, kind: "global" },
        404,
        "not-editable",
      ],
      ["a collection without drafts", { collectionSlug: "authors" }, 409, "no-drafts"],
      ["a collection of users", { collectionSlug: "users" }, 409, "no-drafts"],
    ])("%s", async (_name, overrides, status, reason) => {
      const body = { ...PAGE, ...overrides };

      expect(await handled(answeringWhatItWasGiven(), requestOf(site, body))).toMatchObject({
        body: { reason, saved: false },
        status,
      });
    });

    it.each([
      ["the field is not editable", FIELD_NOT_EDITABLE, 422, "not-editable"],
      ["the field changed since it was shown", FIELD_CHANGED_SINCE_SHOWN, 412, "changed"],
      ["the user may not update the document", DOCUMENT_NOT_UPDATABLE, 403, "not-editable"],
    ])("when the answer says %s", async (_name, refusal, status, reason) => {
      const endpoint = endpointAnswering(async () => refusal);

      expect(await handled(endpoint, requestOf(site, PAGE))).toMatchObject({
        body: { reason, saved: false },
        status,
      });
    });

    it.each([
      ["a lock", Object.assign(new Error("Locked"), { status: 423 }), 423, "locked"],
      [
        "a missing permission",
        Object.assign(new Error("Forbidden"), { status: 403 }),
        403,
        "not-editable",
      ],
      ["a failed validation", Object.assign(new Error("Invalid"), { status: 400 }), 400, "failed"],
      ["an error without a status", new Error("Broken"), 500, "failed"],
      ["a thrown value that is no error", "broken", 500, "failed"],
    ])("when the answer throws %s", async (_name, thrown, status, reason) => {
      const endpoint = endpointAnswering(async () => {
        throw thrown;
      });

      expect(await handled(endpoint, requestOf(site, PAGE))).toMatchObject({
        body: { reason, saved: false },
        status,
      });
    });

    it("when reading the shown draft throws", async () => {
      vi.spyOn(site.payload, "findByID").mockRejectedValueOnce(new Error("Broken"));

      expect(await handled(answeringWhatItWasGiven(), requestOf(site, PAGE))).toMatchObject({
        body: { reason: "failed", saved: false },
        status: 500,
      });
    });
  });

  it("answers what the endpoint answers, with no-store", async () => {
    const { body, response, status } = await handled(
      answeringWhatItWasGiven(),
      requestOf(site, PAGE)
    );

    expect(status).toBe(200);
    expect(body).toEqual({
      asked: PAGE,
      autosave: true,
      shown: expect.objectContaining({ title: SHOWN_TITLE }),
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("refuses an answer with no-store too", async () => {
    const { response } = await handled(
      endpointAnswering(async () => FIELD_NOT_EDITABLE),
      requestOf(site, PAGE)
    );

    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("reads the shown draft as the editor sees it, whole, since a selected read leaves out what Payload stores beside a row", async () => {
    const findByID = vi.spyOn(site.payload, "findByID");
    const edited = { ...PAGE, key: "title.0.text", locale: "en" };

    await handled(answeringWhatItWasGiven(), requestOf(site, edited));

    expect(findByID).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "pages",
        depth: 0,
        draft: true,
        id: Number(site.pageId),
        locale: "en",
        overrideAccess: false,
        showHiddenFields: false,
        user: site.editor,
      })
    );
    expect(findByID).not.toHaveBeenCalledWith(expect.objectContaining({ overrideAccess: true }));
  });

  it("tells whether the drafts of the document autosave", async () => {
    const notice = { collectionSlug: "notice", key: "banner.title", kind: "global", locale: "en" };

    const { body } = await handled(answeringWhatItWasGiven(), requestOf(site, notice));

    expect(body).toMatchObject({ autosave: false });
  });

  it("reads the field of a global", async () => {
    await site.payload.updateGlobal({
      data: { banner: { title: SHOWN_TITLE } },
      draft: true,
      locale: "en",
      slug: "notice",
    });
    const findGlobal = vi.spyOn(site.payload, "findGlobal");
    const global = { collectionSlug: "notice", key: "banner.title", kind: "global", locale: "en" };

    expect(await handled(answeringWhatItWasGiven(), requestOf(site, global))).toMatchObject({
      body: { shown: { banner: { title: SHOWN_TITLE } } },
      status: 200,
    });
    expect(findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({ draft: true, overrideAccess: false, slug: "notice" })
    );
  });

  it("reads the field as it is stored, hidden fields included, and saves a draft with the access of the editor", async () => {
    const findByID = vi.spyOn(site.payload, "findByID");
    const update = vi.spyOn(site.payload, "update");
    const endpoint = endpointAnswering(async (field) => {
      await field.save({ title: "New" });
      return { stored: await field.readStored() };
    });

    const { body } = await handled(endpoint, requestOf(site, PAGE));

    expect(body).toMatchObject({ stored: { title: "New" } });
    for (const [read] of findByID.mock.calls) expect(read).not.toHaveProperty("select");
    const { fallbackLocale, locale, select, showHiddenFields } = findByID.mock.lastCall![0];
    expect({ fallbackLocale, locale, select, showHiddenFields }).toEqual({
      fallbackLocale: false,
      locale: "en",
      select: undefined,
      showHiddenFields: true,
    });
    const saved = update.mock.lastCall![0] as Record<string, unknown>;
    expect(saved.user).toBe(site.editor);
    expect(
      Object.fromEntries(
        [
          "autosave",
          "collection",
          "data",
          "draft",
          "fallbackLocale",
          "id",
          "locale",
          "overrideAccess",
          "overrideLock",
        ].map((key) => [key, saved[key]])
      )
    ).toEqual({
      autosave: true,
      collection: "pages",
      data: { title: "New" },
      draft: true,
      fallbackLocale: false,
      id: Number(site.pageId),
      locale: "en",
      overrideAccess: false,
      overrideLock: false,
    });
  });

  describe("that answers in turn per document", () => {
    const heldAnswers = async () => {
      const order: string[] = [];
      const releases: (() => void)[] = [];
      const endpoint = await endpointOf(
        endpointAnswering(async (_field, asked) => {
          order.push(`began ${asked.docId}`);
          await new Promise<void>((resolve) => releases.push(resolve));
          order.push(`ended ${asked.docId}`);
          return {};
        }, true)
      );
      return { endpoint, order, releases };
    };

    it("begins the answer about a document once the earlier one ended", async () => {
      const { endpoint, order, releases } = await heldAnswers();

      const first = endpoint.handler(requestOf(site, PAGE));
      const second = endpoint.handler(requestOf(site, PAGE));
      await vi.waitFor(() => expect(releases).toHaveLength(1));
      releases[0]!();
      await first;
      await vi.waitFor(() => expect(releases).toHaveLength(2));
      releases[1]!();
      await second;

      const docId = PAGE.docId;
      expect(order).toEqual([
        `began ${docId}`,
        `ended ${docId}`,
        `began ${docId}`,
        `ended ${docId}`,
      ]);
    });

    it("answers about another document meanwhile", async () => {
      const other = await site.payload.create({
        collection: "pages",
        data: { title: "Other" },
        draft: true,
        locale: "en",
      });
      const { endpoint, order, releases } = await heldAnswers();

      const first = endpoint.handler(requestOf(site, PAGE));
      const meanwhile = endpoint.handler(requestOf(site, { ...PAGE, docId: String(other.id) }));
      await vi.waitFor(() => expect(releases).toHaveLength(2));
      for (const release of releases) release();
      await Promise.all([first, meanwhile]);

      expect(order.slice(0, 2)).toEqual([`began ${PAGE.docId}`, `began ${other.id}`]);
    });

    it("answers a later request once an earlier one failed", async () => {
      vi.spyOn(site.payload, "findByID").mockRejectedValueOnce(new Error("Broken"));
      const endpoint = await endpointOf(endpointAnswering(async () => ({ answered: true }), true));

      const failed = endpoint.handler(requestOf(site, PAGE));
      const later = endpoint.handler(requestOf(site, PAGE));

      expect((await failed).status).toBe(500);
      expect(await (await later).json()).toEqual({ answered: true });
    });
  });
});
