import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { caller, project, system } from "../../src";
import { bootFixture, type Booted, createUser, isAdmin, policy } from "../support/fixture";

let booted: Booted;
let adminReq: PayloadRequest;
let editorReq: PayloadRequest;
let ownPageId: number | string;
let otherPageId: number | string;

const requestAs = async (user: object) =>
  await createLocalReq(
    { user: { ...user, collection: "users" } as unknown as TypedUser },
    booted.payload
  );

beforeAll(async () => {
  booted = await bootFixture({
    policy: { ...policy, globals: { settings: { ...policy.globals.settings, read: isAdmin } } },
  });
  const { payload } = booted;
  const admin = await createUser(payload, "admin@test.local", ["admin"]);
  const editor = await createUser(payload, "editor@test.local", ["editor"]);
  const page = (title: string, owner: number | string) =>
    payload.create({
      collection: "pages",
      data: { title, owner: owner as number },
      overrideAccess: true,
    });
  ownPageId = (await page("Own", editor.id)).id;
  otherPageId = (await page("Other", admin.id)).id;
  await payload.updateGlobal({
    slug: "settings",
    data: { siteName: "Site" },
    overrideAccess: true,
  });
  adminReq = await requestAs(admin);
  editorReq = await requestAs(editor);
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("reads that answer null", () => {
  it("findByIDOrNull gives the document the caller may read, and null for a refused or missing one", async () => {
    const own = await caller(editorReq).findByIDOrNull({ collection: "pages", id: ownPageId });
    expect(own?.title).toBe("Own");
    expect(
      await caller(editorReq).findByIDOrNull({ collection: "pages", id: otherPageId })
    ).toBeNull();
    expect(await caller(editorReq).findByIDOrNull({ collection: "pages", id: 999_999 })).toBeNull();
  });

  it("findGlobalOrNull gives the global to a reader and null to a caller the policy refuses", async () => {
    expect((await caller(adminReq).findGlobalOrNull({ slug: "settings" }))?.siteName).toBe("Site");
    expect(await caller(editorReq).findGlobalOrNull({ slug: "settings" })).toBeNull();
  });

  it("system.findByIDOrNull gives null for a missing document and a branded one otherwise", async () => {
    const pages = system(editorReq, "read pages for a test", ["pages"]);
    expect(await pages.findByIDOrNull({ collection: "pages", id: 999_999 })).toBeNull();
    const other = await pages.findByIDOrNull({ collection: "pages", id: otherPageId });
    expect(project(other, (doc) => doc?.title)).toBe("Other");
  });
});
