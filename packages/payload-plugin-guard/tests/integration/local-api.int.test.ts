import { createLocalReq, Forbidden, NotFound, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { caller, project, system } from "../../src";
import { bootFixture, type Booted, createUser, PASSWORD } from "../support/fixture";
import { notesGuard } from "../support/notesPlugin";

let booted: Booted;
let editorReq: PayloadRequest;
let viewerReq: PayloadRequest;
let customerReq: PayloadRequest;
let ownPageId: number | string;
let otherPageId: number | string;
let viewerPageId: number | string;

const asUser = (doc: object, collection: "users" | "customers") =>
  ({ ...doc, collection }) as unknown as TypedUser;

const errorOf = async (run: Promise<unknown>) => {
  try {
    await run;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a rejection");
};

beforeAll(async () => {
  booted = await bootFixture();
  const { payload } = booted;
  const editor = await createUser(payload, "editor@test.local", ["editor"]);
  const other = await createUser(payload, "other@test.local", ["editor"]);
  const viewer = await createUser(payload, "viewer@test.local", ["viewer"]);
  const customer = await payload.create({
    collection: "customers",
    data: { email: "customer@test.local", password: PASSWORD },
    overrideAccess: true,
  });
  ownPageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Own", owner: editor.id as number, secretNote: "own secret" },
      overrideAccess: true,
    })
  ).id;
  otherPageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Other", owner: other.id as number, secretNote: "other secret" },
      overrideAccess: true,
    })
  ).id;
  viewerPageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Viewer's", owner: viewer.id as number },
      overrideAccess: true,
    })
  ).id;
  editorReq = await createLocalReq({ user: asUser(editor, "users") }, payload);
  viewerReq = await createLocalReq({ user: asUser(viewer, "users") }, payload);
  customerReq = await createLocalReq({ user: asUser(customer, "customers") }, payload);
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("caller", () => {
  it("finds only what the caller may read, with field access applied", async () => {
    const found = await caller(editorReq).find({ collection: "pages" });
    expect(found.docs.map((doc) => doc.title)).toEqual(["Own"]);
    expect(found.docs[0]?.secretNote).toBeUndefined();
  });

  it("ignores overrideAccess, user and showHiddenFields passed at runtime", async () => {
    const options = {
      collection: "pages",
      overrideAccess: true,
      user: null,
      showHiddenFields: true,
    };
    const found = await caller(editorReq).find(options as never);
    expect(found.totalDocs).toBe(1);
  });

  it("returns an empty page when read is refused outright, shaped like a filtered miss", async () => {
    const refused = await caller(customerReq).find({ collection: "pages" });
    const missed = await caller(editorReq).find({
      collection: "pages",
      where: { title: { equals: "nothing has this title" } },
    });
    expect(refused).toEqual(missed);
    expect(await caller(customerReq).count({ collection: "pages" })).toEqual({ totalDocs: 0 });
  });

  it("makes a refused document and a missing one indistinguishable", async () => {
    const refused = await errorOf(
      caller(editorReq).findByID({ collection: "pages", id: otherPageId })
    );
    const missing = await errorOf(caller(editorReq).findByID({ collection: "pages", id: 999_999 }));
    const forbiddenRead = await errorOf(
      caller(customerReq).findByID({ collection: "pages", id: ownPageId })
    );
    for (const error of [refused, missing, forbiddenRead]) {
      expect(error).toBeInstanceOf(NotFound);
      expect(error.message).toBe(missing.message);
    }
    const update = await errorOf(
      caller(editorReq).update({ collection: "pages", id: otherPageId, data: { title: "x" } })
    );
    const remove = await errorOf(
      caller(editorReq).delete({ collection: "pages", id: otherPageId })
    );
    expect(update).toBeInstanceOf(NotFound);
    expect(remove).toBeInstanceOf(NotFound);
  });

  it("returns written documents as the caller may read them, or null", async () => {
    const updated = await caller(editorReq).update({
      collection: "pages",
      id: ownPageId,
      data: { title: "Own, renamed" },
    });
    expect(updated?.title).toBe("Own, renamed");
    expect(updated?.secretNote).toBeUndefined();
    const unreadable = await caller(editorReq).create({
      collection: "pages",
      data: { title: "Given away", owner: 123_456 },
    });
    expect(unreadable).toBeNull();
  });

  it("duplicates a readable document as the caller and returns the copy as the caller may read it", async () => {
    const copy = await caller(editorReq).duplicate({
      collection: "pages",
      id: ownPageId,
      data: { title: "Own, copied" },
    });
    expect(copy?.id).not.toBe(ownPageId);
    expect(copy?.title).toBe("Own, copied");
    expect(copy?.secretNote).toBeUndefined();
    const stored = await booted.payload.findByID({ collection: "pages", id: copy?.id as number });
    // Payload 3.97 and later leaves out of the copy what the caller cannot read in the source.
    expect(stored.secretNote).toBeNull();
  });

  it("refuses to duplicate a document the caller cannot read, exactly like a missing one", async () => {
    const missing = await errorOf(
      caller(editorReq).duplicate({ collection: "pages", id: 999_999 })
    );
    const refused = await errorOf(
      caller(editorReq).duplicate({
        collection: "pages",
        id: otherPageId,
        overrideAccess: true,
      } as never)
    );
    const foreign = await errorOf(
      caller(customerReq).duplicate({ collection: "pages", id: ownPageId })
    );
    for (const error of [refused, foreign]) {
      expect(error).toBeInstanceOf(NotFound);
      expect(error.message).toBe(missing.message);
    }
  });

  it("refuses to duplicate when the caller may read the document but not create one", async () => {
    const before = await booted.payload.count({ collection: "pages" });
    const error = await errorOf(
      caller(viewerReq).duplicate({ collection: "pages", id: viewerPageId })
    );
    expect(error).toBeInstanceOf(Forbidden);
    expect(await booted.payload.count({ collection: "pages" })).toEqual(before);
  });

  it("answers can() with the caller's own rights on a document", async () => {
    const me = caller(editorReq);
    expect(await me.can("update", { collection: "pages", id: ownPageId })).toBe(true);
    expect(await me.can("update", { collection: "pages", id: otherPageId })).toBe(false);
    expect(await me.can("delete", { collection: "pages", id: ownPageId })).toBe(false);
    expect(await me.can("create", { collection: "pages" })).toBe(true);
    expect(await caller(customerReq).can("read", { collection: "pages", id: ownPageId })).toBe(
      false
    );
  });
});

describe("caller versions", () => {
  const versionOf = async (parent: number | string) => {
    const { docs } = await booted.payload.findVersions({
      collection: "pages",
      where: { parent: { equals: parent } },
      sort: "createdAt",
    });
    return docs[0]?.id as number | string;
  };

  it("reads only the versions the caller may read, a refused one like a missing one", async () => {
    const own = await caller(editorReq).findVersions({ collection: "pages" });
    const parents = own.docs.map((doc) => doc.parent);
    expect(parents).toContain(ownPageId);
    expect(parents).not.toContain(otherPageId);
    expect(parents).not.toContain(viewerPageId);
    expect((await caller(customerReq).findVersions({ collection: "pages" })).totalDocs).toBe(0);
    const ownVersion = await caller(editorReq).findVersionByID({
      collection: "pages",
      id: String(await versionOf(ownPageId)),
    });
    expect(ownVersion.parent).toBe(ownPageId);
    const refused = await errorOf(
      caller(editorReq).findVersionByID({
        collection: "pages",
        id: String(await versionOf(otherPageId)),
      })
    );
    const missing = await errorOf(
      caller(editorReq).findVersionByID({ collection: "pages", id: "999999" })
    );
    expect(refused).toBeInstanceOf(NotFound);
    expect(refused.message).toBe(missing.message);
  });

  it("restores only a version the caller may read and update", async () => {
    const restored = await caller(editorReq).restoreVersion({
      collection: "pages",
      id: String(await versionOf(ownPageId)),
    });
    expect(restored?.title).toBe("Own");
    expect(restored?.secretNote).toBeUndefined();
    const refused = await errorOf(
      caller(editorReq).restoreVersion({
        collection: "pages",
        id: String(await versionOf(otherPageId)),
      })
    );
    expect(refused).toBeInstanceOf(NotFound);
  });

  it("reads global versions only with readVersions", async () => {
    await booted.payload.updateGlobal({ slug: "settings", data: { siteName: "Versioned" } });
    expect((await caller(editorReq).findGlobalVersions({ slug: "settings" })).totalDocs).toBe(0);
    const versions = await system(editorReq, "read settings history for a test", [
      "settings",
    ]).findGlobalVersions({
      slug: "settings",
    });
    expect(project(versions, (result) => result.totalDocs)).toBeGreaterThan(0);
  });
});

describe("system", () => {
  it("needs a reason and refuses slugs outside its list", async () => {
    expect(() => system(editorReq, " ", ["pages"])).toThrow(/reason/u);
    const pagesOnly = system(editorReq, "read pages for a test", ["pages"]);
    const outside = await errorOf(pagesOnly.find({ collection: "users" as "pages" }));
    expect(outside.message).toMatch(/not allowed on "users"/u);
  });

  it("reads past access at depth 0, and project() gives back plain data", async () => {
    const pages = await system(editorReq, "count all pages for a test", ["pages"]).find({
      collection: "pages",
    });
    expect(pages.totalDocs).toBeGreaterThanOrEqual(2);
    const titles = project(pages, (result) => result.docs.map((doc) => doc.secretNote));
    expect(titles).toContain("other secret");
  });

  it("keeps the locale and the context of a call to itself", async () => {
    const before = { locale: editorReq.locale, context: { ...editorReq.context } };
    const pages = system(editorReq, "read pages for a test", ["pages"]);
    await pages.find({ collection: "pages", locale: "de" as never, context: { ownFlag: true } });
    expect({ locale: editorReq.locale, context: editorReq.context }).toEqual(before);
  });

  it("shares the rest of the context with hooks inside a call and keeps its own keys", async () => {
    const req = await createLocalReq({ context: { changed: ["a"] } }, booted.payload);
    const find = vi.spyOn(booted.payload, "find").mockImplementation(async (options) => {
      const own = (options as { req: PayloadRequest }).req;
      own.context = { ...own.context, ...options.context };
      await Promise.resolve();
      own.context.changed = [...(own.context.changed as string[]), String(options.context?.own)];
      own.context.requestId = "one";
      own.context.own = "written inside";
      return { docs: [] } as never;
    });
    const read = system(req, "read pages for a test", ["pages"]);
    await Promise.all(
      ["b", "c"].map((own) => read.find({ collection: "pages", context: { own } }))
    );
    find.mockRestore();
    expect(req.context).toEqual({ changed: ["a", "b", "c"], requestId: "one" });
  });

  describe("inside a transaction", () => {
    const inTransaction = async (req: PayloadRequest, run: () => Promise<unknown>) => {
      req.transactionID = "open";
      try {
        return { result: await run(), isOpen: req.transactionID === "open" };
      } finally {
        delete req.transactionID;
      }
    };

    it("keeps it open when a document is missing or may not be read", async () => {
      const missing = { collection: "pages", id: 999_999 } as const;
      const read = system(editorReq, "read pages for a test", ["pages"]);
      for (const id of [missing.id, ""]) {
        expect(
          await inTransaction(editorReq, () => read.findByIDOrNull({ ...missing, id }))
        ).toEqual({ result: null, isOpen: true });
      }
      for (const run of [
        () => caller(customerReq).findByIDOrNull(missing),
        () => caller(customerReq).find({ collection: "pages" }),
      ]) {
        expect((await inTransaction(customerReq, run)).isOpen).toBe(true);
      }
    });

    it("never hides a refusal that rolled it back", async () => {
      await expect(
        inTransaction(customerReq, () => caller(customerReq).count({ collection: "pages" }))
      ).rejects.toThrow(/not allowed/u);
    });
  });

  it("updates fields of the published document and leaves the draft as the latest version", async () => {
    const { payload } = booted;
    const page = await payload.create({
      collection: "pages",
      data: { title: "Published", owner: 1, _status: "published" },
      overrideAccess: true,
    });
    await payload.update({
      collection: "pages",
      id: page.id,
      data: { title: "Draft title" },
      draft: true,
      overrideAccess: true,
    });
    const pages = system(editorReq, "move a page's owner for a test", ["pages"]);
    expect(
      await pages.updatePublishedWithoutDraft({
        collection: "pages",
        id: page.id,
        data: { owner: 42 },
      })
    ).toBe(true);
    const published = await payload.findByID({ collection: "pages", id: page.id, draft: false });
    expect(published).toMatchObject({ title: "Published", owner: 42 });
    const latest = await payload.findByID({ collection: "pages", id: page.id, draft: true });
    expect(latest.title).toBe("Draft title");

    const draftOnly = await payload.create({
      collection: "pages",
      data: { title: "Never published" },
      draft: true,
      overrideAccess: true,
    });
    expect(
      await pages.updatePublishedWithoutDraft({
        collection: "pages",
        id: draftOnly.id,
        data: { owner: 7 },
      })
    ).toBe(false);
  });

  it("reads what is stored, without the hooks and the trash of the collection", async () => {
    const { payload } = booted;
    const page = await payload.create({
      collection: "pages",
      data: { title: "Stored", secretNote: "kept", _status: "published" },
      overrideAccess: true,
    });
    await payload.update({
      collection: "pages",
      id: page.id,
      data: { title: "Stored draft" },
      draft: true,
      overrideAccess: true,
    });
    const pages = system(editorReq, "read stored pages for a test", ["pages"]);
    const where = { id: { equals: page.id } };
    expect(await pages.findStored({ collection: "pages", where })).toMatchObject([
      { id: page.id, title: "Stored", secretNote: "kept" },
    ]);
    expect(await pages.findStored({ collection: "pages", where, draft: true })).toMatchObject([
      { id: page.id, title: "Stored draft" },
    ]);
    await expect(pages.findStored({ collection: "users" as "pages", where })).rejects.toThrow(
      /not allowed on "users"/u
    );
  });

  it("locks a document without changing what it holds", async () => {
    const { payload } = booted;
    const pages = system(editorReq, "lock a page for a test", ["pages"]);
    const where = { id: { equals: ownPageId } };
    const [before] = await pages.findStored({ collection: "pages", where });
    await pages.lockUntilCommit("pages");
    await pages.lockDocument({ collection: "pages", id: ownPageId });
    const [after] = await pages.findStored({ collection: "pages", where });
    expect({ ...after, updatedAt: null }).toEqual({ ...before, updatedAt: null });
    expect((await payload.findByID({ collection: "pages", id: ownPageId })).title).toBe("Own");
    await expect(
      pages.lockDocument({ collection: "users" as "pages", id: ownPageId })
    ).rejects.toThrow(/not allowed on "users"/u);
  });

  it("refuses updatePublishedWithoutDraft outside its slugs, fields and value types", async () => {
    const pages = system(editorReq, "probe the published-field write for a test", ["pages"]);
    const id = ownPageId;
    await expect(
      pages.updatePublishedWithoutDraft({ collection: "users" as "pages", id, data: { owner: 1 } })
    ).rejects.toThrow(/not allowed on "users"/u);
    await expect(
      pages.updatePublishedWithoutDraft({ collection: "pages", id, data: { missing: 1 } })
    ).rejects.toThrow(/stored fields outside rows and localized groups, and no points; "missing"/u);
    await expect(
      pages.updatePublishedWithoutDraft({ collection: "pages", id, data: { owner: "1" } })
    ).rejects.toThrow(/"owner" takes a number/u);
  });
});

describe("row writes", () => {
  const notesSystem = (reason: string) => {
    if (!notesGuard.system) {
      throw new Error("the notes plugin did not run");
    }
    return notesGuard.system(editorReq, reason);
  };

  it("inserts, compare-and-sets and deletes rows of a collection the plugin owns and locks", async () => {
    const { payload } = booted;
    const notes = notesSystem("write notes rows for a test");
    await notes.insertRow({ collection: "notes-log", data: { text: "row one", author: 5 } });
    const [row] = (
      await payload.find({ collection: "notes-log", where: { text: { equals: "row one" } } })
    ).docs;
    expect(row?.author).toBe(5);
    const id = row?.id as number;

    const stale = await notes.updateRowIf({
      collection: "notes-log",
      id,
      where: { author: { equals: 6 } },
      data: { text: "lost race" },
    });
    expect(stale).toBeNull();
    const won = await notes.updateRowIf({
      collection: "notes-log",
      id,
      where: { author: { equals: 5 } },
      data: { text: "row two", author: 6 },
    });
    expect(project(won, (value) => value?.text)).toBe("row two");

    await notes.deleteRows({ collection: "notes-log", where: { id: { equals: id } } });
    expect(
      (await payload.count({ collection: "notes-log", where: { id: { equals: id } } })).totalDocs
    ).toBe(0);
  });

  it("refuses row writes on a collection the plugin manages but does not own", async () => {
    const notes = notesSystem("probe row writes for a test");
    await expect(notes.insertRow({ collection: "pages", data: { title: "x" } })).rejects.toThrow(
      /the plugin "notes" owns and locks "create"; "pages" is not one/u
    );
    await expect(
      notes.updateRowIf({ collection: "pages", id: ownPageId, data: { title: "x" } })
    ).rejects.toThrow(/locks "update"/u);
    await expect(
      notes.deleteRows({ collection: "pages", where: { id: { equals: ownPageId } } })
    ).rejects.toThrow(/locks "delete"/u);
    expect((await booted.payload.findByID({ collection: "pages", id: ownPageId })).title).toBe(
      "Own"
    );
  });

  it("refuses every row write on the standalone system, even on a locked collection", async () => {
    const standalone = system(editorReq, "probe row writes for a test", ["notes-log"]);
    await expect(
      standalone.insertRow({ collection: "notes-log", data: { text: "x" } })
    ).rejects.toThrow(/need the system of a guarded plugin/u);
    await expect(
      standalone.deleteRows({ collection: "notes-log", where: { id: { exists: true } } })
    ).rejects.toThrow(/need the system of a guarded plugin/u);
  });
});

describe("read-only slugs of a plugin", () => {
  it("lets the plugin's system read the slugs it lists in reads() and refuses every write", async () => {
    if (!notesGuard.system) {
      throw new Error("the notes plugin did not run");
    }
    const users = notesGuard.system(editorReq, "read users for a test");
    const found = await users.find({ collection: "users", where: { roles: { equals: "viewer" } } });
    expect(project(found, (result) => result.totalDocs)).toBe(1);
    await expect(
      users.create({ collection: "users", data: { email: "x@test.local", password: PASSWORD } })
    ).rejects.toThrow(/may only read "users"/u);
    await expect(
      users.update({ collection: "users", id: viewerPageId, data: { name: "x" } })
    ).rejects.toThrow(/may only read "users"/u);
    await expect(users.delete({ collection: "users", id: viewerPageId })).rejects.toThrow(
      /may only read "users"/u
    );
    await expect(
      users.updatePublishedWithoutDraft({ collection: "users", id: 1, data: { name: "x" } })
    ).rejects.toThrow(/may only read "users"/u);
  });
});
