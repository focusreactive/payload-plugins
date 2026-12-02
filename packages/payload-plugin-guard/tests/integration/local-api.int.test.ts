import { createLocalReq, Forbidden, NotFound, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { caller, project, system } from "../../src";
import { bootFixture, type Booted, createUser, PASSWORD } from "../support/fixture";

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
    expect(stored.secretNote).toBe("own secret");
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
});
