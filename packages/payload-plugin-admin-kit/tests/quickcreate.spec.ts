import type { PayloadRequest, SanitizedPermissions } from "payload";
import { describe, expect, it, vi } from "vitest";

import { quickActions } from "../src/dashboard/factories";
import type { AdminKitOptions, CreateEntry } from "../src/types";
import { sanitizedConfig, sanitizedReq } from "./config-fixture";
import { memoryLists, range } from "./viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { actionItems, loadActions } = await import("../src/dashboard/kinds/actions");

const permissions = (
  access: Record<string, { read?: boolean; create?: boolean }>
): SanitizedPermissions => ({ collections: access }) as unknown as SanitizedPermissions;

const collection = (slug: string, singular: string, hidden?: boolean) => ({
  slug,
  labels: { singular, plural: `${singular}s` },
  admin: hidden ? { hidden } : {},
  fields: [{ name: "title", type: "text" as const }],
});

const reqWith = async (options: AdminKitOptions = {}) =>
  sanitizedReq(
    await sanitizedConfig(
      [
        collection("pages", "Page"),
        collection("posts", "Post"),
        collection("playground", "Playground"),
        collection("secrets", "Secret", true),
      ],
      options
    )
  );

const req = await reqWith();

const slugs = (items: { slug: string }[]) => items.map((item) => item.slug);

const items = (
  from: PayloadRequest,
  access: SanitizedPermissions | undefined,
  entries?: CreateEntry[],
  roles: string[] = []
) => actionItems({ req: from, permissions: access, roles, entries });

describe("quick actions", () => {
  it("offers a collection the viewer can create and read, with its singular label", () => {
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: false },
    });
    expect(items(req, access)).toEqual([{ slug: "pages", label: "Page" }]);
  });

  it("drops a collection the viewer can create but not read, which would open Nothing found", () => {
    const access = permissions({
      pages: { read: true, create: true },
      playground: { read: false, create: true },
    });
    expect(slugs(items(req, access))).toEqual(["pages"]);
    expect(slugs(items(req, access, ["playground", "pages"]))).toEqual(["pages"]);
  });

  it("keeps the configured order and drops an unknown slug", () => {
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: true },
    });
    expect(slugs(items(req, access, ["posts", "missing", "pages"]))).toEqual(["posts", "pages"]);
  });

  it("drops a collection hidden from the admin, listed or not", async () => {
    const access = permissions({
      pages: { read: true, create: true },
      secrets: { read: true, create: true },
    });
    expect(slugs(items(req, access))).toEqual(["pages"]);
    expect(slugs(items(req, access, ["secrets", "pages"]))).toEqual(["pages"]);

    const byFunction = await reqWith();
    const pages = byFunction.payload.config.collections.find(({ slug }) => slug === "pages");
    Object.assign(pages?.admin ?? {}, { hidden: () => true });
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
    expect(items(req, access, entries)).toEqual([{ slug: "pages", label: "Landing page" }]);
    expect(slugs(items(req, access, entries, ["editor"]))).toEqual(["pages", "posts"]);
  });

  it("offers nothing without permissions", () => {
    expect(items(req, undefined)).toEqual([]);
  });

  it("falls back to the create option's collections and is empty when nothing is left", async () => {
    const options: AdminKitOptions = { create: { collections: ["posts"] } };
    const withCreate = await reqWith(options);
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: true },
    });
    const ctx = {
      req: withCreate,
      permissions: access,
      roles: [],
      range: range(),
      options,
      key: "create",
      lists: memoryLists({}),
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
