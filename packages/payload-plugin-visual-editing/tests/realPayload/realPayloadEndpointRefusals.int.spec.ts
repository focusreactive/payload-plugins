import type { Access, Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Credentials } from "../support/unsavedRichTextRequests";

import { readUnsavedRichText } from "../../src/index";
import {
  VE_DOCUMENTS_PATH,
  VE_FIELD_EDIT_PATH,
  VE_MEDIA_OPTIONS_PATH,
  VE_PREVIEW_GRANT_PATH,
  VE_RICH_TEXT_VALUE_PATH,
  VE_UNSAVED_RICH_TEXT_PATH,
} from "../../src/shared/protocol";

import { withBody } from "../support/accessPolicy";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { article, page, seedPages } from "../support/richTextPages";
import { EDITOR, OUTSIDER, READER, signIn } from "../support/unsavedRichTextRequests";

const WITHOUT_PREVIEW: Credentials = { email: "no-preview@example.com", password: "no-preview" };
const WITHOUT_EDITING: Credentials = { email: "no-editing@example.com", password: "no-editing" };
const CUSTOMER: Credentials = { email: "customer@example.com", password: "customer-password" };

type Answer = { status: number; body: Record<string, unknown> };

const everyoneButTheOutsider: Access = ({ req }) => req.user?.email !== OUTSIDER.email;
const everyoneButTheReader: Access = ({ req }) => req.user?.email !== READER.email;

describe("the endpoints of visual editing, asked by someone who may not", () => {
  let payload: Payload;
  let pageId: string;
  const headersOf: Record<string, Headers> = {};

  const call = async (path: string, body: unknown, headers = new Headers()): Promise<Answer> => {
    const endpoint = payload.config.endpoints.find((candidate) => candidate.path === path);
    const sent = new Headers(headers);
    sent.set("Content-Type", "application/json");
    const { user } = await payload.auth({ headers: sent });
    const req = await createLocalReq(
      { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
      payload
    );
    withBody(req, JSON.stringify(body));
    const response = (await endpoint!.handler(req)) as Response;
    return { body: (await response.json()) as Record<string, unknown>, status: response.status };
  };

  const bodiesOf = () => ({
    [VE_DOCUMENTS_PATH]: { documents: [page(pageId)], locale: "en" },
    [VE_FIELD_EDIT_PATH]: { ...page(pageId), key: "label", locale: "en", value: "Changed" },
    [VE_MEDIA_OPTIONS_PATH]: { ...page(pageId), key: "image", locale: "en", page: 1, search: "" },
    [VE_PREVIEW_GRANT_PATH]: page(pageId),
    [VE_RICH_TEXT_VALUE_PATH]: { ...page(pageId), key: "body", locale: "en" },
  });

  const grantFor = async (who: string, docId = pageId) =>
    (await call(VE_PREVIEW_GRANT_PATH, page(docId), headersOf[who])).body.grant as string;

  const unsavedReadWith = (grant: string) =>
    call(VE_UNSAVED_RICH_TEXT_PATH, {
      grant,
      request: { field: { ...page(pageId), key: "body" }, locale: "en", state: article() },
    });

  const userOf = async (who: string) => (await payload.auth({ headers: headersOf[who]! })).user!;

  beforeAll(async () => {
    payload = await startRealPayload({
      canRead: everyoneButTheOutsider,
      canUpdate: everyoneButTheReader,
      collections: [{ slug: "customers", auth: true, fields: [] }],
      name: "endpoint-refusals",
      plugin: { inlineEditing: true, instantPreview: true },
    });
    ({ landing: pageId } = await seedPages(payload));
    for (const [who, credentials] of Object.entries({
      editor: EDITOR,
      outsider: OUTSIDER,
      reader: READER,
      withoutEditing: WITHOUT_EDITING,
      withoutPreview: WITHOUT_PREVIEW,
    })) {
      headersOf[who] = await signIn(payload, credentials);
    }
    const denied = { withoutEditing: ["editInline"], withoutPreview: ["preview"] };
    for (const [who, deniedCapabilities] of Object.entries(denied)) {
      const { id } = await userOf(who);
      await payload.update({ collection: "users", data: { deniedCapabilities }, id });
    }
    await payload.create({ collection: "customers", data: CUSTOMER });
    const { token } = await payload.login({ collection: "customers", data: CUSTOMER });
    headersOf.customer = new Headers({ Authorization: `JWT ${token}` });
  }, START_TIMEOUT_MS);

  afterAll(() => payload.destroy());

  const ALL_PATHS = [
    VE_PREVIEW_GRANT_PATH,
    VE_FIELD_EDIT_PATH,
    VE_RICH_TEXT_VALUE_PATH,
    VE_MEDIA_OPTIONS_PATH,
    VE_DOCUMENTS_PATH,
  ] as const;

  const EDITING_PATHS = ALL_PATHS.filter((path) => path !== VE_PREVIEW_GRANT_PATH);

  it.each(ALL_PATHS)("%s refuses an anonymous caller with 401", async (path) => {
    expect((await call(path, bodiesOf()[path])).status).toBe(401);
  });

  it.each(ALL_PATHS)("%s refuses a user of another auth collection with 403", async (path) => {
    expect((await call(path, bodiesOf()[path], headersOf.customer)).status).toBe(403);
  });

  it("refuses a preview grant to an admin user without the preview capability", async () => {
    const answer = await call(VE_PREVIEW_GRANT_PATH, page(pageId), headersOf.withoutPreview);

    expect(answer.status).toBe(403);
  });

  it.each(EDITING_PATHS)(
    "%s refuses an admin user without the inline editing capability with 403",
    async (path) => {
      expect((await call(path, bodiesOf()[path], headersOf.withoutEditing)).status).toBe(403);
    }
  );

  it.each([VE_FIELD_EDIT_PATH, VE_RICH_TEXT_VALUE_PATH, VE_MEDIA_OPTIONS_PATH] as const)(
    "%s refuses a user with the capability who may not update the document with 403",
    async (path) => {
      expect((await call(path, bodiesOf()[path], headersOf.reader)).status).toBe(403);
    }
  );

  it("lists a document the user may read but not update as opening in the admin", async () => {
    const answer = await call(VE_DOCUMENTS_PATH, bodiesOf()[VE_DOCUMENTS_PATH], headersOf.reader);

    expect(answer.body.documents).toEqual([
      expect.objectContaining({ inline: "admin", reason: "read-only" }),
    ]);
  });

  it("lists nothing of a document the user may not read", async () => {
    const answer = await call(VE_DOCUMENTS_PATH, bodiesOf()[VE_DOCUMENTS_PATH], headersOf.outsider);

    expect(answer.body.documents).toEqual([]);
  });

  it("answers a user who may not update the same whether the base they send is the stored value or not", async () => {
    const edit = bodiesOf()[VE_FIELD_EDIT_PATH];
    const stored = await payload.findByID({ collection: "pages", draft: true, id: pageId });

    const withTheStoredBase = await call(
      VE_FIELD_EDIT_PATH,
      { ...edit, base: stored.label ?? "" },
      headersOf.reader
    );
    const withAnotherBase = await call(
      VE_FIELD_EDIT_PATH,
      { ...edit, base: "Surely not the stored label" },
      headersOf.reader
    );

    expect(withTheStoredBase).toEqual(withAnotherBase);
    expect(withTheStoredBase.status).toBe(403);
  });

  it("signs no grant for a document that does not exist", async () => {
    const answer = await call(VE_PREVIEW_GRANT_PATH, page("987654"), headersOf.editor);

    expect(answer).toEqual({ body: { grant: null }, status: 404 });
  });

  it("signs no grant for a document the user may not read", async () => {
    const answer = await call(VE_PREVIEW_GRANT_PATH, page(pageId), headersOf.outsider);

    expect(answer).toEqual({ body: { grant: null }, status: 404 });
  });

  it("reads with a grant for as long as its user keeps the preview capability", async () => {
    await signIn(payload, { email: "loses-preview@example.com", password: "loses-preview" }).then(
      (headers) => {
        headersOf.losesPreview = headers;
      }
    );
    const grant = await grantFor("losesPreview");
    expect((await unsavedReadWith(grant)).status).toBe(200);

    const { id } = await userOf("losesPreview");
    await payload.update({
      collection: "users",
      data: { deniedCapabilities: ["preview"] },
      id,
    });

    expect((await unsavedReadWith(grant)).status).toBe(401);
  });

  it("reads with a grant only while the session it was given in lasts", async () => {
    headersOf.logsOut = await signIn(payload, {
      email: "logs-out@example.com",
      password: "logs-out",
    });
    const grant = await grantFor("logsOut");
    expect((await unsavedReadWith(grant)).status).toBe(200);

    const { id } = await userOf("logsOut");
    await payload.update({ collection: "users", data: { sessions: [] }, id });

    expect((await unsavedReadWith(grant)).status).toBe(401);
  });

  describe("readUnsavedRichText, which the site's own server code calls", () => {
    const readAs = (headers: Headers | undefined) =>
      readUnsavedRichText({
        headers: headers ?? new Headers(),
        payload,
        request: { field: { ...page(pageId), key: "body" }, locale: "en", state: article() },
      });

    it("reads for an admin user with the preview capability", async () => {
      expect(await readAs(headersOf.editor)).not.toBeNull();
    });

    it.each([
      ["nobody signed in", undefined],
      ["a user of another auth collection", "customer"],
      ["an admin user without the preview capability", "withoutPreview"],
    ])("reads nothing for %s", async (_name, who) => {
      expect(await readAs(who ? headersOf[who] : undefined)).toBeNull();
    });
  });
});
