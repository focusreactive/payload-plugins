import type { Access, Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { VE_DOCUMENTS_LIMIT, VE_DOCUMENTS_PATH } from "../../src/shared/protocol";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, OUTSIDER, READER, signIn } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

type Answer = { status: number; documents: unknown };

const everyoneButTheOutsider: Access = ({ req }) => req.user?.email !== OUTSIDER.email;
const everyoneButTheReader: Access = ({ req }) => req.user?.email !== READER.email;

const collectionDocument = (collectionSlug: string, docId: string) => ({
  collectionSlug,
  docId,
  kind: "collection" as const,
});

const globalDocument = (collectionSlug: string) => ({ collectionSlug, kind: "global" as const });

describe("the documents endpoint", () => {
  let payload: Payload;
  let editor: Headers;
  let outsider: Headers;
  let reader: Headers;

  const post = async (
    body: string,
    headers: Headers | null,
    contentType = "application/json"
  ): Promise<Answer> => {
    const endpoint = payload.config.endpoints.find(({ path }) => path === VE_DOCUMENTS_PATH);
    const user = headers ? (await payload.auth({ headers })).user : null;
    const sent = new Headers(headers ?? undefined);
    sent.set("Content-Type", contentType);
    const req = await createLocalReq(
      { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
      payload
    );
    withBody(req, body);
    const response = (await endpoint!.handler(req)) as Response;
    const { documents } = (await response.json()) as { documents: unknown };
    return { documents, status: response.status };
  };

  const ask = async (documents: unknown[], headers = editor, locale = "en") =>
    (await post(JSON.stringify({ documents, locale }), headers)).documents;

  beforeAll(async () => {
    payload = await startRealPayload({
      canRead: everyoneButTheOutsider,
      canUpdate: everyoneButTheReader,
      collections: [
        {
          admin: { useAsTitle: "name" },
          fields: [{ name: "name", type: "text", localized: true }],
          labels: {
            plural: { de: "Kopfzeilen", en: "Headers" },
            singular: { de: "Kopfzeile", en: "Header" },
          },
          slug: "headers",
          versions: { drafts: { autosave: true } },
        },
        {
          fields: [{ name: "name", type: "text" }],
          labels: {
            plural: () => "Footers",
            singular: ({ i18n }) => (i18n.language === "de" ? "Fußzeile" : "Footer"),
          },
          slug: "footers",
          versions: { drafts: true },
        },
      ],
      globals: [
        {
          access: { update: ({ data }) => data?.status === "open" },
          fields: [
            { name: "headline", type: "text" },
            { name: "status", type: "text" },
          ],
          slug: "bulletin",
          versions: { drafts: true },
        },
      ],
      name: "document-info",
      plugin: { inlineEditing: true, instantPreview: true },
    });
    editor = await signIn(payload, EDITOR);
    outsider = await signIn(payload, OUTSIDER);
    reader = await signIn(payload, READER);
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.destroy();
  });

  const createIn = async (collection: string, data: Record<string, unknown>) => {
    const created = await payload.create({ collection, data, draft: true, locale: "en" });
    return String(created.id);
  };

  it("tells that a document of a collection with drafts is edited inline, with its label", async () => {
    const pageId = await createIn("pages", { label: "Home" });

    expect(await ask([collectionDocument("pages", pageId)])).toEqual([
      { ...collectionDocument("pages", pageId), inline: "inline", label: "Page" },
    ]);
  });

  it("names a document of a collection with autosaved drafts by its title in the asked locale", async () => {
    const headerId = await createIn("headers", { name: "Main nav" });
    await payload.update({
      collection: "headers",
      data: { name: "Hauptmenü" },
      draft: true,
      id: headerId,
      locale: "de",
    });

    expect(await ask([collectionDocument("headers", headerId)])).toEqual([
      {
        ...collectionDocument("headers", headerId),
        inline: "inline",
        label: "Header",
        title: "Main nav",
      },
    ]);
    expect(await ask([collectionDocument("headers", headerId)], editor, "de")).toEqual([
      expect.objectContaining({ title: "Hauptmenü" }),
    ]);
  });

  it("reads a label given per language and a label given as a function", async () => {
    const footerId = await createIn("footers", { name: "Bottom" });

    expect(await ask([collectionDocument("footers", footerId)])).toEqual([
      expect.objectContaining({ label: "Footer" }),
    ]);
  });

  it("opens a document of a collection without drafts in the admin", async () => {
    const authorId = await createIn("authors", { name: "Ann" });

    expect(await ask([collectionDocument("authors", authorId)])).toEqual([
      {
        ...collectionDocument("authors", authorId),
        inline: "admin",
        label: "Author",
        reason: "no-drafts",
      },
    ]);
  });

  it("opens a user in the admin", async () => {
    const [user] = (await payload.find({ collection: "users", limit: 1 })).docs;

    expect(await ask([collectionDocument("users", String(user!.id))])).toEqual([
      expect.objectContaining({ inline: "admin", reason: "no-drafts" }),
    ]);
  });

  it("tells that a global with drafts is edited inline and a global without drafts opens in the admin", async () => {
    expect(await ask([globalDocument("notice"), globalDocument("settings")])).toEqual([
      { ...globalDocument("notice"), inline: "inline", label: "Notice" },
      { ...globalDocument("settings"), inline: "admin", label: "Settings", reason: "no-drafts" },
    ]);
  });

  it("lets the update access of a global read the whole global", async () => {
    await payload.updateGlobal({
      data: { headline: "Today", status: "open" },
      locale: "en",
      slug: "bulletin",
    });

    expect(await ask([globalDocument("bulletin")])).toEqual([
      { ...globalDocument("bulletin"), inline: "inline", label: "Bulletin" },
    ]);
  });

  it("opens a document the user may read but not update in the admin", async () => {
    const pageId = await createIn("pages", { label: "Home" });

    expect(await ask([collectionDocument("pages", pageId)], reader)).toEqual([
      expect.objectContaining({ inline: "admin", reason: "read-only" }),
    ]);
  });

  it("leaves out a document the user may not read and a document that does not exist", async () => {
    const pageId = await createIn("pages", { label: "Home" });
    const authorId = await createIn("authors", { name: "Ann" });

    expect(
      await ask(
        [
          collectionDocument("pages", pageId),
          collectionDocument("pages", "999999"),
          collectionDocument("nowhere", "1"),
          collectionDocument("authors", authorId),
        ],
        outsider
      )
    ).toEqual([expect.objectContaining({ collectionSlug: "authors" })]);
  });

  it("answers nothing to a request without a signed in user", async () => {
    const answer = await post(JSON.stringify({ documents: [globalDocument("notice")] }), null);

    expect(answer).toEqual({ documents: undefined, status: 401 });
  });

  it("reads no body that is not sent as JSON", async () => {
    const body = JSON.stringify({ documents: [globalDocument("notice")] });

    expect(await post(body, editor, "text/plain")).toEqual({ documents: undefined, status: 415 });
  });

  it("refuses a request for more documents than it answers at once", async () => {
    const documents = Array.from({ length: VE_DOCUMENTS_LIMIT + 1 }, () =>
      globalDocument("notice")
    );

    expect(await post(JSON.stringify({ documents }), editor)).toEqual({
      documents: [],
      status: 400,
    });
    expect(await ask(documents.slice(0, VE_DOCUMENTS_LIMIT))).toHaveLength(VE_DOCUMENTS_LIMIT);
  });

  it("refuses a locale the project does not have", async () => {
    const body = JSON.stringify({ documents: [globalDocument("notice")], locale: "fr" });

    expect(await post(body, editor)).toEqual({ documents: [], status: 400 });
  });
});
