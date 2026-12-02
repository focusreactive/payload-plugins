import type { SanitizedPermissions } from "payload";
import { describe, expect, it, vi } from "vitest";

import { quickActions } from "../src/dashboard/factories.js";
import type { AdminKitOptions, CreateEntry } from "../src/types.js";
import { fakeReq, range } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { actionItems, loadActions } = await import("../src/dashboard/kinds/actions.js");

const permissions = (
  access: Record<string, { read?: boolean; create?: boolean }>
): SanitizedPermissions => ({ collections: access }) as unknown as SanitizedPermissions;

const reqWith = (options: AdminKitOptions = {}) =>
  fakeReq({
    collections: {
      pages: { label: "Page" },
      posts: { label: "Post" },
      playground: { label: "Playground" },
      secrets: { label: "Secret", hidden: true },
    },
    options,
  });

const slugs = (items: { slug: string }[]) => items.map((item) => item.slug);

const items = (
  req: ReturnType<typeof reqWith>,
  access: SanitizedPermissions | undefined,
  entries?: CreateEntry[],
  roles: string[] = []
) => actionItems({ req, permissions: access, roles, entries });

describe("quick actions", () => {
  it("offers a collection the viewer can create and read, with its singular label", () => {
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: false },
    });
    expect(items(reqWith(), access)).toEqual([{ slug: "pages", label: "Page" }]);
  });

  it("drops a collection the viewer can create but not read, which would open Nothing found", () => {
    const access = permissions({
      pages: { read: true, create: true },
      playground: { read: false, create: true },
    });
    expect(slugs(items(reqWith(), access))).toEqual(["pages"]);
    expect(slugs(items(reqWith(), access, ["playground", "pages"]))).toEqual(["pages"]);
  });

  it("keeps the configured order and drops an unknown slug", () => {
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: true },
    });
    expect(slugs(items(reqWith(), access, ["posts", "missing", "pages"]))).toEqual([
      "posts",
      "pages",
    ]);
  });

  it("drops a collection hidden from the admin, listed or not", () => {
    const access = permissions({
      pages: { read: true, create: true },
      secrets: { read: true, create: true },
    });
    expect(slugs(items(reqWith(), access))).toEqual(["pages"]);
    expect(slugs(items(reqWith(), access, ["secrets", "pages"]))).toEqual(["pages"]);

    const byFunction = reqWith();
    (byFunction.payload.config.collections[0] as { admin: { hidden: unknown } }).admin.hidden =
      () => true;
    expect(slugs(items(byFunction, access))).toEqual([]);
  });

  it("respects an entry's roles and label", () => {
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: true },
    });
    const entries: CreateEntry[] = [
      { collection: "pages", label: "Landing page" },
      { collection: "posts", roles: ["editor"] },
    ];
    expect(items(reqWith(), access, entries)).toEqual([{ slug: "pages", label: "Landing page" }]);
    expect(slugs(items(reqWith(), access, entries, ["editor"]))).toEqual(["pages", "posts"]);
  });

  it("offers nothing without permissions", () => {
    expect(items(reqWith(), undefined)).toEqual([]);
  });

  it("falls back to the create option's collections and is empty when nothing is left", async () => {
    const req = reqWith({ create: { collections: ["posts"] } });
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: true },
    });
    const ctx = {
      req,
      permissions: access,
      range: range(),
      options: req.payload.config.custom.adminKit,
      key: "create",
    };
    expect(await loadActions(ctx, quickActions({ label: "Create" }))).toEqual({
      state: "ready",
      model: { items: [{ slug: "posts", label: "Post" }] },
    });
    expect(
      await loadActions(ctx, quickActions({ label: "Create", collections: ["playground"] }))
    ).toEqual({ state: "empty" });
  });
});
