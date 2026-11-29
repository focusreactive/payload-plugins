import { describe, expect, it } from "vitest";

import { defaultBuildAdminEditUrl } from "../../src/shared/buildAdminEditUrl";

describe("defaultBuildAdminEditUrl", () => {
  it("builds collection URL with veFocus query param", () => {
    const url = defaultBuildAdminEditUrl({
      docId: "abc",
      collectionSlug: "pages",
      kind: "collection",
      path: "hero.0.richText",
    });
    expect(url).toBe("/admin/collections/pages/abc?veFocus=hero.0.richText");
  });

  it("builds global URL without docId", () => {
    const url = defaultBuildAdminEditUrl({
      docId: undefined,
      collectionSlug: "siteSettings",
      kind: "global",
      path: "defaultFaqSet",
    });
    expect(url).toBe("/admin/globals/siteSettings?veFocus=defaultFaqSet");
  });

  it("appends locale when provided", () => {
    const url = defaultBuildAdminEditUrl({
      docId: "abc",
      collectionSlug: "pages",
      kind: "collection",
      path: "title",
      locale: "en",
    });
    expect(url).toBe("/admin/collections/pages/abc?veFocus=title&locale=en");
  });

  it("URL-encodes the path", () => {
    const url = defaultBuildAdminEditUrl({
      docId: "abc",
      collectionSlug: "pages",
      kind: "collection",
      path: "a/b c",
    });
    expect(url).toContain("veFocus=a%2Fb%20c");
  });
});

describe("defaultBuildAdminEditUrl — parts of the address", () => {
  it("encodes the slug and the id, so neither adds a path segment or a query", () => {
    const url = defaultBuildAdminEditUrl({
      collectionSlug: "pages/../users",
      docId: "7?veFocus=email#x",
      kind: "collection",
      path: "title",
    });
    expect(url).toBe("/admin/collections/pages%2F..%2Fusers/7%3FveFocus%3Demail%23x?veFocus=title");
  });

  it("encodes the slug of a global", () => {
    const url = defaultBuildAdminEditUrl({
      collectionSlug: "site settings",
      docId: undefined,
      kind: "global",
      path: "",
    });
    expect(url).toBe("/admin/globals/site%20settings");
  });

  it("builds one slash after an admin that is served from the root", () => {
    const url = defaultBuildAdminEditUrl({
      adminBasePath: "/",
      collectionSlug: "pages",
      docId: "abc",
      kind: "collection",
      path: "title",
    });
    expect(url).toBe("/collections/pages/abc?veFocus=title");
  });

  it("drops a slash the admin path ends with", () => {
    const url = defaultBuildAdminEditUrl({
      adminBasePath: "/cms/",
      collectionSlug: "header",
      docId: undefined,
      kind: "global",
      path: "",
    });
    expect(url).toBe("/cms/globals/header");
  });
});

describe("defaultBuildAdminEditUrl — empty path", () => {
  it("omits veFocus when path is empty", () => {
    const url = defaultBuildAdminEditUrl({
      path: "",
      collectionSlug: "media",
      kind: "collection",
      docId: "m-1",
    });
    expect(url).toBe("/admin/collections/media/m-1");
  });

  it("includes only locale when path is empty but locale is set", () => {
    const url = defaultBuildAdminEditUrl({
      path: "",
      collectionSlug: "media",
      kind: "collection",
      docId: "m-1",
      locale: "fr",
    });
    expect(url).toBe("/admin/collections/media/m-1?locale=fr");
  });

  it("names the key of a field in a row, so the admin finds the row once the rows moved", () => {
    const url = defaultBuildAdminEditUrl({
      collectionSlug: "header",
      docId: "3",
      key: "nav.r2.label",
      kind: "collection",
      locale: "en",
      path: "nav.1.label",
    });
    expect(url).toBe(
      "/admin/collections/header/3?veFocus=nav.1.label&veKey=nav.r2.label&locale=en"
    );
  });

  it("names no key that is the path itself", () => {
    const url = defaultBuildAdminEditUrl({
      collectionSlug: "pages",
      docId: "1",
      key: "title",
      kind: "collection",
      path: "title",
    });
    expect(url).toBe("/admin/collections/pages/1?veFocus=title");
  });
});
