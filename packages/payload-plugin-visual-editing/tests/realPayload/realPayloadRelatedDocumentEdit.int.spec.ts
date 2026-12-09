import type { Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { VE_DOCUMENTS_PATH, VE_FIELD_EDIT_PATH } from "../../src/shared/protocol";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

type Answer = { status: number; body: Record<string, unknown> };

type Row = { id: string; label: string };

describe("an edit on the page of a document the page only shows", () => {
  let payload: Payload;
  let editor: Headers;

  const post = async (path: string, body: unknown): Promise<Answer> => {
    const endpoint = payload.config.endpoints.find((candidate) => candidate.path === path);
    const { user } = await payload.auth({ headers: editor });
    const sent = new Headers(editor);
    sent.set("Content-Type", "application/json");
    const req = await createLocalReq(
      { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
      payload
    );
    withBody(req, JSON.stringify(body));
    const response = (await endpoint!.handler(req)) as Response;
    return { body: (await response.json()) as Record<string, unknown>, status: response.status };
  };

  const headerOf = (docId: string, key: string) => ({
    collectionSlug: "headers",
    docId,
    key,
    kind: "collection",
    locale: "en",
  });

  const readHeader = async (id: string, draft: boolean) =>
    (await payload.findByID({
      collection: "headers",
      context: { visualEditing: false },
      depth: 0,
      draft,
      id,
      locale: "en",
    })) as unknown as { nav: Row[] };

  const versionsOf = async (collection: string, id: string) =>
    (
      await payload.findVersions({
        collection,
        limit: 0,
        where: { parent: { equals: id } },
      })
    ).totalDocs;

  const seed = async () => {
    const header = await payload.create({
      collection: "headers",
      data: { _status: "published", nav: [{ label: "Docs" }, { label: "Blog" }] },
      locale: "en",
    });
    const page = await payload.create({
      collection: "pages",
      data: { _status: "published", label: "Home" },
      locale: "en",
    });
    const [, blog] = (header.nav as Row[]) ?? [];
    return { blog: blog!, headerId: String(header.id), pageId: String(page.id) };
  };

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [
        {
          fields: [{ fields: [{ name: "label", type: "text" }], name: "nav", type: "array" }],
          labels: { plural: "Headers", singular: "Header" },
          slug: "headers",
          versions: { drafts: true },
        },
        { fields: [{ name: "name", type: "text" }], slug: "categories" },
      ],
      name: "related-document-edit",
      plugin: { inlineEditing: true, instantPreview: true },
    });
    editor = await signIn(payload, EDITOR);
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.destroy();
  });

  it("writes the draft of that document and leaves its published version and the page as they are", async () => {
    const { blog, headerId, pageId } = await seed();
    const pageVersions = await versionsOf("pages", pageId);
    const headerVersions = await versionsOf("headers", headerId);

    const answer = await post(VE_FIELD_EDIT_PATH, {
      ...headerOf(headerId, `nav.${blog.id}.label`),
      base: "Blog",
      value: "Journal",
    });

    expect(answer).toEqual({
      body: { autosave: false, saved: true, value: "Journal" },
      status: 200,
    });
    expect((await readHeader(headerId, true)).nav.map(({ label }) => label)).toEqual([
      "Docs",
      "Journal",
    ]);
    expect((await readHeader(headerId, false)).nav.map(({ label }) => label)).toEqual([
      "Docs",
      "Blog",
    ]);
    expect(await versionsOf("headers", headerId)).toBe(headerVersions + 1);
    expect(await versionsOf("pages", pageId)).toBe(pageVersions);
  });

  it("refuses an edit begun from a value another editor changed since", async () => {
    const { blog, headerId } = await seed();
    await payload.update({
      collection: "headers",
      data: { nav: [{ label: "Docs" }, { id: blog.id, label: "News" }] },
      draft: true,
      id: headerId,
      locale: "en",
    });

    const answer = await post(VE_FIELD_EDIT_PATH, {
      ...headerOf(headerId, `nav.${blog.id}.label`),
      base: "Blog",
      value: "Journal",
    });

    expect(answer).toEqual({ body: { reason: "changed", saved: false }, status: 412 });
  });

  it("opens a document of a collection without drafts in the admin and saves nothing into it", async () => {
    const category = await payload.create({ collection: "categories", data: { name: "News" } });
    const document = {
      collectionSlug: "categories",
      docId: String(category.id),
      kind: "collection",
    };

    const info = await post(VE_DOCUMENTS_PATH, { documents: [document], locale: "en" });
    const answer = await post(VE_FIELD_EDIT_PATH, {
      ...document,
      key: "name",
      locale: "en",
      value: "Updates",
    });

    expect(info.body.documents).toEqual([
      { ...document, inline: "admin", label: "Category", reason: "no-drafts" },
    ]);
    expect(answer).toEqual({ body: { reason: "no-drafts", saved: false }, status: 409 });
    const stored = await payload.findByID({ collection: "categories", id: category.id });
    expect(stored.name).toBe("News");
  });

  it("tells the page that a header with drafts is edited inline", async () => {
    const { headerId } = await seed();

    const info = await post(VE_DOCUMENTS_PATH, {
      documents: [{ collectionSlug: "headers", docId: headerId, kind: "collection" }],
      locale: "en",
    });

    expect(info.body.documents).toEqual([
      expect.objectContaining({ inline: "inline", label: "Header" }),
    ]);
  });
});
