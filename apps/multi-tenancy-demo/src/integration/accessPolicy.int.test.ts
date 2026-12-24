import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { getPayload, handleEndpoints, type Payload } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Page, User } from "../payload-types";

const draft = vi.hoisted(() => ({ disable: vi.fn(), enable: vi.fn() }));

vi.mock("next/headers", () => ({ draftMode: async () => draft }));

const PASSWORD = "isolation-test-password";
const dir = mkdtempSync(join(tmpdir(), "multi-tenancy-demo-"));

let payload: Payload;
const pages: Record<"aPublished" | "aDraft" | "bPublished" | "bDraft", Page> = {} as never;
const tenantIds = { a: 0, b: 0 };
const auth: Record<"admin" | "editorA" | "noRole", Record<string, string>> = {} as never;
let editorAId: number;

const REFUSED = [403, 404];

const request = (path: string, init: RequestInit = {}) =>
  handleEndpoints({
    config: payload.config,
    request: new Request(`http://localhost/api${path}`, init),
  });

const json = (body: unknown, headers: Record<string, string> = {}, method = "POST") => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

const idsOf = async (response: Response) =>
  ((await response.json()) as { docs: { id: number }[] }).docs.map(({ id }) => id).sort();

const signIn = async (email: string) => {
  const response = await request("/users/login", json({ email, password: PASSWORD }));
  const { token } = (await response.json()) as { token: string };
  return { authorization: `JWT ${token}` };
};

const createUser = (email: string, data: Partial<User>) =>
  payload.create({
    collection: "users",
    data: { email, password: PASSWORD, ...data },
    overrideAccess: true,
  });

const createPage = (slug: string, tenant: number, status: "draft" | "published") =>
  payload.create({
    collection: "pages",
    data: { title: slug, slug, tenant, _status: status },
    draft: status === "draft",
    overrideAccess: true,
  });

beforeAll(async () => {
  const databaseUrl = `file:${join(dir, "test.db")}`;
  process.stdout.write(`multi-tenancy-demo integration test database: ${databaseUrl}\n`);
  Object.assign(process.env, { DATABASE_URL: databaseUrl, PAYLOAD_SECRET: "isolation-test" });
  const { default: demoConfig } = await import("../payload.config");
  const config = await demoConfig;
  config.typescript = { ...config.typescript, autoGenerate: false };
  payload = await getPayload({ config });

  const tenant = (slug: string) =>
    payload.create({ collection: "tenants", data: { name: slug, slug }, overrideAccess: true });
  tenantIds.a = (await tenant("tenant-a")).id;
  tenantIds.b = (await tenant("tenant-b")).id;

  pages.aPublished = await createPage("a-published", tenantIds.a, "published");
  pages.aDraft = await createPage("a-draft", tenantIds.a, "draft");
  pages.bPublished = await createPage("b-published", tenantIds.b, "published");
  pages.bDraft = await createPage("b-draft", tenantIds.b, "draft");

  const both = [{ tenant: tenantIds.a }, { tenant: tenantIds.b }];
  await createUser("admin@demo.test", { roles: ["admin"], tenants: both });
  editorAId = (
    await createUser("editor-a@demo.test", {
      roles: ["editor"],
      tenants: [{ tenant: tenantIds.a }],
    })
  ).id;
  await createUser("norole@demo.test", { tenants: [{ tenant: tenantIds.a }] });

  auth.admin = await signIn("admin@demo.test");
  auth.editorA = await signIn("editor-a@demo.test");
  auth.noRole = await signIn("norole@demo.test");
});

afterAll(async () => {
  await payload?.db.destroy?.();
  rmSync(dir, { recursive: true, force: true });
});

describe("multi-tenancy-demo access policy", () => {
  it("shows anonymous visitors and users without a role only published pages", async () => {
    const published = [pages.aPublished.id, pages.bPublished.id].sort();
    expect(await idsOf(await request("/pages"))).toEqual(published);
    expect(await idsOf(await request("/pages", { headers: auth.noRole }))).toEqual(published);
    expect((await request(`/pages/${pages.aDraft.id}`)).status).toBe(404);
    expect((await request(`/pages/${pages.aDraft.id}?draft=true`)).status).toBe(404);
  });

  it("refuses page and user writes and user reads to anonymous visitors and users without a role", async () => {
    const page = { title: "x", slug: "x", tenant: tenantIds.a };
    for (const headers of [{}, auth.noRole]) {
      expect((await request("/pages", json(page, headers))).status).toBe(403);
      expect(REFUSED).toContain(
        (await request(`/pages/${pages.aPublished.id}`, json({ title: "y" }, headers, "PATCH")))
          .status
      );
      expect((await request("/users", { headers })).status).toBe(403);
    }
    const unchanged = await payload.findByID({ collection: "pages", id: pages.aPublished.id });
    expect(unchanged.title).toBe("a-published");
  });

  it("lets an editor of tenant A read and write only tenant A's pages", async () => {
    const own = [pages.aPublished.id, pages.aDraft.id].sort();
    expect(await idsOf(await request("/pages", { headers: auth.editorA }))).toEqual(own);
    expect((await request(`/pages/${pages.bPublished.id}`, { headers: auth.editorA })).status).toBe(
      404
    );
    const versions = await request("/pages/versions", { headers: auth.editorA });
    const versionParents = ((await versions.json()) as { docs: { parent: number }[] }).docs.map(
      ({ parent }) => parent
    );
    expect(versionParents.length).toBeGreaterThan(0);
    expect(versionParents.every((parent) => own.includes(parent))).toBe(true);

    const patchB = await request(
      `/pages/${pages.bPublished.id}`,
      json({ title: "taken over" }, auth.editorA, "PATCH")
    );
    expect(REFUSED).toContain(patchB.status);
    const deleteB = await request(`/pages/${pages.bDraft.id}`, {
      method: "DELETE",
      headers: auth.editorA,
    });
    expect(REFUSED).toContain(deleteB.status);
    const intoB = await request(
      "/pages",
      json({ title: "planted", slug: "planted", tenant: tenantIds.b }, auth.editorA)
    );
    expect(intoB.status).toBe(400);
    const moveToB = await request(
      `/pages/${pages.aPublished.id}`,
      json({ tenant: tenantIds.b }, auth.editorA, "PATCH")
    );
    expect(moveToB.status).toBe(400);

    const bPages = await payload.find({
      collection: "pages",
      where: { tenant: { equals: tenantIds.b } },
      draft: true,
    });
    expect(bPages.docs.map(({ title }) => title).sort()).toEqual(["b-draft", "b-published"]);

    const ownPage = await request(
      "/pages",
      json({ title: "own", slug: "own", tenant: tenantIds.a }, auth.editorA)
    );
    expect(ownPage.status).toBe(201);
  });

  it("refuses a new page without a tenant, as a draft or published", async () => {
    for (const _status of ["draft", "published"]) {
      const response = await request(
        `/pages?draft=${_status === "draft"}`,
        json({ title: "tenantless", slug: `tenantless-${_status}`, _status }, auth.editorA)
      );
      expect(response.status).toBe(400);
    }
    const found = await payload.find({
      collection: "pages",
      draft: true,
      where: { title: { equals: "tenantless" } },
    });
    expect(found.totalDocs).toBe(0);
  });

  it("keeps an editor out of other accounts, roles and tenant assignments", async () => {
    expect(await idsOf(await request("/users", { headers: auth.editorA }))).toEqual([editorAId]);
    await request(
      `/users/${editorAId}`,
      json({ roles: ["admin"], tenants: [{ tenant: tenantIds.b }] }, auth.editorA, "PATCH")
    );
    const editor = await payload.findByID({ collection: "users", id: editorAId, depth: 0 });
    expect(editor.roles).toEqual(["editor"]);
    expect(editor.tenants?.map(({ tenant }) => tenant)).toEqual([tenantIds.a]);
    expect((await request("/tenants", json({ name: "c", slug: "c" }, auth.editorA))).status).toBe(
      403
    );
  });

  it("lets the admin read every tenant's pages", async () => {
    const all = Object.values(pages)
      .map(({ id }) => id)
      .sort();
    const listed = await idsOf(await request("/pages?limit=100", { headers: auth.admin }));
    expect(all.every((id) => listed.includes(id))).toBe(true);
  });
});

const preview = async (path: string, headers: Record<string, string> = {}) => {
  const { GET } = await import("@/app/(frontend)/next/preview/route");
  return GET(
    new Request(`http://localhost/next/preview?path=${encodeURIComponent(path)}`, { headers })
  );
};
const redirectOf = (outcome: Promise<unknown>) =>
  outcome
    .then(() => null)
    .catch((error: { digest?: string }) => error.digest?.split(";")[2] ?? null);

describe("draft mode routes", () => {
  beforeEach(() => {
    draft.enable.mockClear();
    draft.disable.mockClear();
  });

  it("refuses draft mode to anonymous visitors and users without a role", async () => {
    expect((await preview("/a-published")).status).toBe(401);
    expect((await preview("/a-published", auth.noRole)).status).toBe(403);
    expect(draft.enable).not.toHaveBeenCalled();
  });

  it("starts draft mode for an editor and redirects only within the site", async () => {
    expect(await redirectOf(preview("/a-published", auth.editorA))).toBe("/a-published");
    expect(draft.enable).toHaveBeenCalledTimes(1);

    expect((await preview("/\\evil.example", auth.editorA)).status).toBe(400);
    expect((await preview("/.//evil.example", auth.editorA)).status).toBe(400);
    expect(draft.enable).toHaveBeenCalledTimes(1);
  });

  it("leaves draft mode for anyone and never redirects off the site", async () => {
    const { GET } = await import("@/app/(frontend)/next/exit-preview/route");
    const exit = (path: string) =>
      redirectOf(
        GET(new Request(`http://localhost/next/exit-preview?path=${encodeURIComponent(path)}`))
      );

    expect(await exit("/a-published")).toBe("/a-published");
    expect(await exit("//evil.example")).toBe("/");
    expect(await exit("/.//evil.example")).toBe("/");
    expect(draft.disable).toHaveBeenCalledTimes(3);
  });
});
