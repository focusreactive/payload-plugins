import type { Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readUnsavedRichText } from "../../src/index";
import { VE_DOCUMENTS_PATH } from "../../src/shared/protocol";

import { withBody } from "../support/accessPolicy";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { article, page, seedPages } from "../support/richTextPages";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";

describe("a project without localization that is sent a locale", () => {
  let payload: Payload;
  let editor: Headers;
  let pageId: string;

  const postDocuments = async (body: unknown) => {
    const endpoint = payload.config.endpoints.find(({ path }) => path === VE_DOCUMENTS_PATH);
    const { user } = await payload.auth({ headers: editor });
    const headers = new Headers(editor);
    headers.set("Content-Type", "application/json");
    const req = await createLocalReq(
      { req: { headers } as Partial<PayloadRequest>, user: user ?? undefined },
      payload
    );
    withBody(req, JSON.stringify(body));
    const response = (await endpoint!.handler(req)) as Response;
    return { json: (await response.json()) as unknown, status: response.status };
  };

  beforeAll(async () => {
    payload = await startRealPayload({
      name: "without-locales",
      plugin: { inlineEditing: true, instantPreview: true },
      withoutLocales: true,
    });
    editor = await signIn(payload, EDITOR);
    ({
      pages: { landing: pageId },
    } = { pages: await seedPages(payload) });
  }, START_TIMEOUT_MS);

  afterAll(() => payload.destroy());

  const documents = () => [{ collectionSlug: "pages", docId: pageId, kind: "collection" }];

  it("answers the documents endpoint the same with a locale as without one", async () => {
    const without = await postDocuments({ documents: documents() });
    const withLocale = await postDocuments({ documents: documents(), locale: "en" });

    expect(without.status).toBe(200);
    expect(withLocale).toEqual(without);
    expect((withLocale.json as { documents: unknown[] }).documents).toHaveLength(1);
  });

  it("still refuses a locale that is not a string", async () => {
    const { status } = await postDocuments({ documents: documents(), locale: 5 });

    expect(status).toBe(400);
  });

  it("reads an unsaved rich text state with a locale", async () => {
    const read = await readUnsavedRichText({
      headers: editor,
      payload,
      request: { field: { ...page(pageId), key: "body" }, locale: "en", state: article() },
    });

    expect(read).not.toBeNull();
  });
});
