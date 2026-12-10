import type { Access, Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { StoredDocument } from "../../src/server/storedDocument";

import { storedDocumentOf } from "../../src/server/storedDocument";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, READER, signIn, WRITER } from "../support/unsavedRichTextRequests";

type User = NonNullable<PayloadRequest["user"]>;

const IN_ENGLISH = { depth: 0, locale: "en" };

const holdsHeadline = (headline: string) => (version: unknown) =>
  (version as { headline?: unknown }).headline === headline;

const holdsTitle = (title: string) => (version: unknown) =>
  (version as { title?: unknown }).title === title;

const updatedByAllButTheReader: Access = ({ id, req }) => {
  if (id !== undefined && req.user?.email === WRITER.email) {
    throw new Error("The access service is unreachable");
  }
  return req.user?.email !== READER.email;
};

describe("a stored document", () => {
  let payload: Payload;
  let editor: User;
  let reader: User;
  let writer: User;
  let pageId: string;

  const userOf = async (credentials: typeof EDITOR) =>
    (await payload.auth({ headers: await signIn(payload, credentials) })).user as User;

  const requestOf = (user: User) => createLocalReq({ user }, payload);

  const pageDocument = () =>
    storedDocumentOf(payload, {
      collectionSlug: "pages",
      docId: pageId,
      kind: "collection",
    }) as StoredDocument;

  const notice = () =>
    storedDocumentOf(payload, { collectionSlug: "notice", kind: "global" }) as StoredDocument;

  beforeAll(async () => {
    payload = await startRealPayload({
      canUpdate: updatedByAllButTheReader,
      collections: [
        {
          slug: "articles",
          admin: { useAsTitle: "headline" },
          fields: [{ name: "headline", type: "text" }],
          labels: { plural: "Stories", singular: "Story" },
          versions: { drafts: { autosave: true } },
        },
        {
          slug: "notes",
          access: { update: () => ({ headline: { equals: "Open" } }) },
          fields: [{ name: "headline", type: "text", localized: true }],
          versions: { drafts: true },
        },
      ],
      globals: [
        {
          slug: "bulletin",
          fields: [{ name: "headline", type: "text" }],
          versions: { drafts: true },
        },
        {
          slug: "announcement",
          access: { update: () => ({ headline: { equals: "Open" } }) },
          fields: [{ name: "headline", type: "text" }],
          versions: { drafts: true },
        },
      ],
      name: "stored-document",
    });
    editor = await userOf(EDITOR);
    reader = await userOf(READER);
    writer = await userOf(WRITER);
    const page = await payload.create({
      collection: "pages",
      data: { label: "Published", secret: "Hidden", title: "Published" },
      locale: "en",
    });
    pageId = String(page.id);
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.destroy();
  });

  describe("is named", () => {
    it.each([
      ["a collection the config does not have", { collectionSlug: "missing", docId: "1" }],
      ["a document of a collection without an id", { collectionSlug: "pages" }],
      ["an id the collection cannot have", { collectionSlug: "pages", docId: "one" }],
    ])("by nothing for %s", (_name, named) => {
      expect(storedDocumentOf(payload, { kind: "collection", ...named })).toBeNull();
    });

    it.each([
      ["a global the config does not have", { collectionSlug: "missing" }],
      ["a global with an id", { collectionSlug: "notice", docId: "1" }],
    ])("by nothing for %s", (_name, named) => {
      expect(storedDocumentOf(payload, { kind: "global", ...named })).toBeNull();
    });
  });

  it("tells the label of its collection or global and the field of its title", async () => {
    const story = await payload.create({ collection: "articles", data: { headline: "News" } });
    const article = storedDocumentOf(payload, {
      collectionSlug: "articles",
      docId: String(story.id),
      kind: "collection",
    }) as StoredDocument;
    const req = await requestOf(editor);

    expect(article.label(req)).toBe("Story");
    expect(article.titleField()).toBe("headline");
    expect(pageDocument().titleField()).toBeNull();
    expect(notice().label(req)).toBe("Notice");
    expect(notice().titleField()).toBeNull();
  });

  it("tells whether it has drafts and whether they autosave", () => {
    const articles = storedDocumentOf(payload, {
      collectionSlug: "articles",
      docId: "1",
      kind: "collection",
    });
    const author = storedDocumentOf(payload, {
      collectionSlug: "authors",
      docId: "1",
      kind: "collection",
    });
    const user = storedDocumentOf(payload, {
      collectionSlug: "users",
      docId: "1",
      kind: "collection",
    });

    expect(pageDocument().drafts()).toEqual({ autosave: false });
    expect(articles?.drafts()).toEqual({ autosave: true });
    expect(notice().drafts()).toEqual({ autosave: false });
    expect(author?.drafts()).toBeNull();
    expect(user?.drafts()).toBeNull();
  });

  it("lists the fields of its collection or global", () => {
    expect(pageDocument().fields()).toContainEqual(expect.objectContaining({ name: "title" }));
    expect(notice().fields()).toContainEqual(expect.objectContaining({ name: "banner" }));
  });

  describe("may be updated", () => {
    it("by a user the update access lets", async () => {
      expect(await pageDocument().mayUpdate(await requestOf(editor), "en")).toBe(true);
    });

    it("by no user the update access refuses", async () => {
      expect(await pageDocument().mayUpdate(await requestOf(reader), "en")).toBe(false);
    });

    it("by no user whose update access cannot be checked", async () => {
      expect(await pageDocument().mayUpdate(await requestOf(writer), "en")).toBe(false);
    });

    it.each([
      ["Open", true],
      ["Closed", false],
    ])("as a %s document its update query matches or not", async (headline, mayUpdate) => {
      const note = await payload.create({ collection: "notes", data: { headline } });
      const document = storedDocumentOf(payload, {
        collectionSlug: "notes",
        docId: String(note.id),
        kind: "collection",
      }) as StoredDocument;

      expect(await document.mayUpdate(await requestOf(editor), "en")).toBe(mayUpdate);
    });

    it("as a global by a user its update access lets", async () => {
      expect(await notice().mayUpdate(await requestOf(editor), "en")).toBe(true);
    });

    it("checks a localized update query in the edit locale", async () => {
      const { id } = await payload.create({
        collection: "notes",
        data: { headline: "Open" },
        locale: "en",
      });
      await payload.update({ collection: "notes", id, data: { headline: "Closed" }, locale: "de" });
      const document = storedDocumentOf(payload, {
        collectionSlug: "notes",
        docId: String(id),
        kind: "collection",
      }) as StoredDocument;
      const req = await createLocalReq({ locale: "en", user: editor }, payload);

      expect(await document.mayUpdate(req, "en")).toBe(true);
      expect(await document.mayUpdate(req, "de")).toBe(false);
      expect(req.locale).toBe("en");
    });

    it.each([
      ["Open", true],
      ["Closed", false],
    ])("as a %s global its update query matches or not", async (headline, allowed) => {
      await payload.updateGlobal({ slug: "announcement", data: { headline } });
      const document = storedDocumentOf(payload, {
        collectionSlug: "announcement",
        kind: "global",
      }) as StoredDocument;

      expect(await document.mayUpdate(await requestOf(editor), "en")).toBe(allowed);
    });
  });

  describe("read", () => {
    it("as the editor sees it, without its hidden fields", async () => {
      const read = await pageDocument().readAsTheEditor({ ...IN_ENGLISH, user: editor });

      expect(read).toMatchObject({ label: "Published", title: "Published" });
      expect(read).not.toHaveProperty("secret");
    });

    it("as it is stored, with its hidden fields", async () => {
      const read = await pageDocument().readAsStored({ ...IN_ENGLISH, user: editor });

      expect(read).toMatchObject({ secret: "Hidden", title: "Published" });
    });

    it("only the fields it is asked for", async () => {
      const read = await pageDocument().readAsTheEditor({
        ...IN_ENGLISH,
        select: { title: true },
        user: editor,
      });

      expect(read).toMatchObject({ title: "Published" });
      expect(read).not.toHaveProperty("label");
    });
  });

  it("saves a draft as the editor and leaves the published document as it is", async () => {
    await pageDocument().saveDraft({
      autosave: false,
      data: { title: "Drafted" },
      key: "title",
      locale: "en",
      user: editor,
    });

    expect(await pageDocument().readAsTheEditor({ ...IN_ENGLISH, user: editor })).toMatchObject({
      title: "Drafted",
    });
    expect(await payload.findByID({ collection: "pages", id: pageId, locale: "en" })).toMatchObject(
      { title: "Published" }
    );
  });

  it("refuses to save a draft the editor may not save", async () => {
    await expect(
      pageDocument().saveDraft({
        autosave: false,
        data: { title: "No" },
        key: "title",
        locale: "en",
        user: reader,
      })
    ).rejects.toThrow();
  });

  it("tells whether one of its latest versions holds a value", async () => {
    await pageDocument().saveDraft({
      autosave: false,
      data: { title: "Versioned" },
      key: "title",
      locale: "en",
      user: editor,
    });
    expect(
      await pageDocument().anyLatestVersionHolds(editor, "en", "title", holdsTitle("Versioned"))
    ).toBe(true);
    expect(
      await pageDocument().anyLatestVersionHolds(editor, "en", "title", holdsTitle("Never"))
    ).toBe(false);
  });

  it("reads and saves a draft of a global", async () => {
    const bulletin = storedDocumentOf(payload, {
      collectionSlug: "bulletin",
      kind: "global",
    }) as StoredDocument;

    await bulletin.saveDraft({
      autosave: false,
      data: { headline: "Announced" },
      key: "headline",
      locale: "en",
      user: editor,
    });

    expect(await bulletin.readAsTheEditor({ ...IN_ENGLISH, user: editor })).toMatchObject({
      headline: "Announced",
    });
  });

  it("tells whether one of the latest versions of a global holds a value", async () => {
    const bulletin = storedDocumentOf(payload, {
      collectionSlug: "bulletin",
      kind: "global",
    }) as StoredDocument;
    await bulletin.saveDraft({
      autosave: false,
      data: { headline: "Versioned" },
      key: "headline",
      locale: "en",
      user: editor,
    });
    expect(
      await bulletin.anyLatestVersionHolds(editor, "en", "headline", holdsHeadline("Versioned"))
    ).toBe(true);
    expect(
      await bulletin.anyLatestVersionHolds(editor, "en", "headline", holdsHeadline("Never"))
    ).toBe(false);
  });
});
