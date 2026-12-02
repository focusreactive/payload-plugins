import type { SanitizedPermissions } from "payload";
import { describe, expect, it, vi } from "vitest";

import type { LegacyAdminKitOptions as AdminKitOptions } from "../src/types.js";
import { fakeReq } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Button: () => null }));

const { quickCreateLinks } = await import("../src/dashboard/QuickCreateWidget.js");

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

const slugs = (links: { slug: string }[]) => links.map((link) => link.slug);

describe("quick create links", () => {
  it("offers a collection the viewer can create and read, with its singular label", () => {
    const links = quickCreateLinks(
      reqWith(),
      permissions({ pages: { read: true, create: true }, posts: { read: true, create: false } })
    );
    expect(links).toEqual([
      { slug: "pages", href: "/admin/collections/pages/create", label: "Page" },
    ]);
  });

  it("drops a collection the viewer can create but not read, which would open Nothing found", () => {
    const access = permissions({
      pages: { read: true, create: true },
      playground: { read: false, create: true },
    });
    expect(slugs(quickCreateLinks(reqWith(), access))).toEqual(["pages"]);
    expect(
      slugs(
        quickCreateLinks(
          reqWith({
            dashboard: { layouts: { default: [] }, quickCreate: ["playground", "pages"] },
          }),
          access
        )
      )
    ).toEqual(["pages"]);
  });

  it("keeps the configured order and drops an unknown slug", () => {
    const req = reqWith({
      dashboard: { layouts: { default: [] }, quickCreate: ["posts", "missing", "pages"] },
    });
    const access = permissions({
      pages: { read: true, create: true },
      posts: { read: true, create: true },
    });
    expect(slugs(quickCreateLinks(req, access))).toEqual(["posts", "pages"]);
  });

  it("drops a collection hidden from the admin, listed or not", () => {
    const access = permissions({
      pages: { read: true, create: true },
      secrets: { read: true, create: true },
    });
    expect(slugs(quickCreateLinks(reqWith(), access))).toEqual(["pages"]);

    const listed = reqWith({
      dashboard: { layouts: { default: [] }, quickCreate: ["secrets", "pages"] },
    });
    expect(slugs(quickCreateLinks(listed, access))).toEqual(["pages"]);

    const byFunction = reqWith();
    (byFunction.payload.config.collections[0] as { admin: { hidden: unknown } }).admin.hidden =
      () => true;
    expect(slugs(quickCreateLinks(byFunction, access))).toEqual([]);
  });

  it("builds the link under a custom admin route", () => {
    const req = reqWith();
    (req.payload.config as unknown as { routes: { admin: string } }).routes.admin = "/cms";
    const [link] = quickCreateLinks(req, permissions({ pages: { read: true, create: true } }));
    expect(link?.href).toBe("/cms/collections/pages/create");
  });

  it("offers nothing without permissions", () => {
    expect(quickCreateLinks(reqWith(), undefined)).toEqual([]);
  });
});
