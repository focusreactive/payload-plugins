import type { Payload, PayloadRequest } from "payload";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { VeEditedField } from "../../src/shared/protocol";

import { draftFieldEndpoint } from "../../src/server/fieldEdit/draftField";
import { readEditedField } from "../../src/shared/fieldEdit";

import { endpointOf } from "../support/accessPolicy";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";

const endpoint = draftFieldEndpoint({
  answer: async (_field, asked) => ({ asked }),
  path: "/visual-editing/draft-field",
  readAsked: readEditedField,
  refusedAnswer: { saved: false },
});

describe("an endpoint of a draft field in a project without locales", () => {
  let payload: Payload;
  let editor: PayloadRequest["user"];
  let page: VeEditedField;

  beforeAll(async () => {
    payload = await startRealPayload({
      name: "draft-field-without-locales",
      plugin: { inlineEditing: true, instantPreview: true },
      withoutLocales: true,
    });
    ({ user: editor } = await payload.auth({ headers: await signIn(payload, EDITOR) }));
    const created = await payload.create({ collection: "pages", data: { title: "Shown" } });
    page = { collectionSlug: "pages", docId: String(created.id), key: "title", kind: "collection" };
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.destroy();
  });

  it("passes no locale on", async () => {
    const req = {
      headers: new Headers({ "Content-Type": "application/json" }),
      payload,
      body: Response.json({ ...page, locale: "en" }).body,
      user: editor,
    } as PayloadRequest;

    const response = await (await endpointOf(endpoint)).handler(req);

    expect(await response.json()).toEqual({ asked: page });
  });
});
