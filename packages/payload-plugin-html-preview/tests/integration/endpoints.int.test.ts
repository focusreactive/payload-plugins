import { createLocalReq } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { signAssetToken } from "../../src/lib/assetToken";
import { ASSET_TOKEN_TTL_MS, MAX_ASSET_BYTES, MAX_ID_LIST } from "../../src/lib/constants";
import {
  boot,
  type Booted,
  createUser,
  json,
  login,
  OTHER_SITE,
  type Role,
  siteUrls,
} from "../support/fixture";
import { fakeSite, SITE } from "../support/site";

const site = fakeSite();
let booted: Booted;
let headers: Record<Role | "customer", Record<string, string>>;
let ownPage: string;
let otherPage: string;

type Who = keyof typeof headers;

const get = (path: string, who?: Who) => booted.request(path, { headers: who ? headers[who] : {} });
const post = (path: string, body: unknown, who?: Who, extra: Record<string, string> = {}) =>
  booted.request(path, json(body, { ...(who ? headers[who] : {}), ...extra }));

const pagePath = (id: string) => `/html-preview/page/pages/${id}`;
const render = (id: string, who?: Who, data: object = { title: "Draft title" }) =>
  post("/html-preview/render", { collection: "pages", id, data, scrollY: 640 }, who);

const assetBase = (html: string) => {
  const base = /<base href="([^"]+)">/u.exec(html)?.[1];
  if (!base) {
    throw new Error("the page has no base");
  }
  return new URL(base);
};

beforeAll(async () => {
  vi.stubGlobal("fetch", site.fetchStub);
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "users", "admin@test.local", ["admin"]);
  const editor = await createUser(payload, "users", "editor@test.local", ["editor"]);
  await createUser(payload, "users", "guest@test.local", ["guest"]);
  await createUser(payload, "customers", "customer@test.local");
  const page = (owner: unknown) =>
    payload.create({ collection: "pages", data: { title: "p", owner } as never });
  ownPage = String((await page(editor.id)).id);
  otherPage = String((await page(999)).id);
  headers = {
    admin: await login(booted, "users", "admin@test.local"),
    editor: await login(booted, "users", "editor@test.local"),
    guest: await login(booted, "users", "guest@test.local"),
    customer: await login(booted, "customers", "customer@test.local"),
  };
});

beforeEach(() => {
  site.reset();
  siteUrls.clear();
});

afterAll(async () => {
  await booted?.cleanup();
  vi.unstubAllGlobals();
});

describe("who may see a preview", () => {
  const sends = [
    { name: "the saved page", send: (id: string, who?: Who) => get(pagePath(id), who) },
    { name: "an unsaved render", send: (id: string, who?: Who) => render(id, who) },
  ];

  it.each(sends)("$name refuses anonymous, foreign and unentitled callers", async ({ send }) => {
    expect((await send(ownPage)).status).toBe(401);
    expect((await send(ownPage, "customer")).status).toBe(403);
    expect((await send(ownPage, "guest")).status).toBe(403);
    expect(site.calls).toHaveLength(0);
  });

  it.each(sends)("$name refuses a document the caller cannot read", async ({ send }) => {
    expect((await send(otherPage, "editor")).status).toBe(404);
    expect(site.calls).toHaveLength(0);
  });

  it.each(sends)("$name answers an entitled caller who can read the document", async ({ send }) => {
    expect((await send(ownPage, "editor")).status).toBe(200);
    expect((await send(otherPage, "admin")).status).toBe(200);
  });

  it("refuses an unsaved render with a relationship list longer than the limit", async () => {
    const related = Array.from({ length: MAX_ID_LIST + 1 }, (_, i) => i + 1);
    expect((await render(ownPage, "editor", { title: "x", related })).status).toBe(400);
    expect(site.calls).toHaveLength(0);
  });

  it("answers a site url that is not a url with a logged error, not a crash", async () => {
    siteUrls.set(ownPage, "not a url");
    expect((await get(pagePath(ownPage), "editor")).status).toBe(502);
    expect((await render(ownPage, "editor")).status).toBe(502);
  });

  it("refuses a collection the plugin does not preview", async () => {
    const res = await post(
      "/html-preview/render",
      { collection: "users", id: "1", data: {} },
      "admin"
    );
    expect(res.status).toBe(400);
    expect((await get("/html-preview/page/users/1", "admin")).status).toBe(400);
  });

  it("refuses an unsaved render that is not JSON, too large or without data", async () => {
    const form = await booted.request("/html-preview/render", {
      method: "POST",
      headers: { ...headers.editor, "content-type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(JSON.stringify({ title: "x" }))}`,
    });
    expect(form.status).toBe(415);
    const huge = await render(ownPage, "editor", { title: "x".repeat(3 * 1024 * 1024) });
    expect(huge.status).toBe(413);
    const empty = await post(
      "/html-preview/render",
      { collection: "pages", id: ownPage },
      "editor"
    );
    expect(empty.status).toBe(400);
    expect(site.calls).toHaveLength(0);
  });
});

describe("the admin's live preview", () => {
  const previewUrl = async (who: Who) => {
    const { payload } = booted;
    const { url } = payload.collections.pages.config.admin.livePreview ?? {};
    if (typeof url !== "function") {
      throw new TypeError("pages has no live preview url function");
    }
    const { user } = await payload.auth({ headers: new Headers(headers[who]) });
    const req = await createLocalReq({ user: user ?? undefined }, payload);
    return url({
      collectionConfig: payload.collections.pages.config,
      data: { id: ownPage, updatedAt: "2026-01-01T00:00:00.000Z" },
      locale: { code: "en", label: "" },
      payload,
      req,
    });
  };

  it("is not offered to a user without the preview capability", async () => {
    expect(await previewUrl("guest")).toBeNull();
    expect(await previewUrl("customer")).toBeNull();
  });

  it("points a user with the preview capability at the page endpoint", async () => {
    expect(await previewUrl("editor")).toContain(pagePath(ownPage));
  });
});

describe("the preview never runs as the CMS origin", () => {
  it("serves the saved page sandboxed, with scripts but without the CMS origin", async () => {
    const res = await get(pagePath(ownPage), "editor");
    expect(res.headers.get("content-security-policy")).toBe("sandbox allow-scripts");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain("<h1>Saved page</h1>");
    expect(html).toContain('src="/api/html-preview/frame/click-to-edit.js"');
    expect(site.calls).toMatchObject([
      { url: `${SITE}/pages/${ownPage}`, method: "GET", redirect: "manual" },
    ]);
    expect(site.calls[0]?.headers.get("x-preview-secret")).toBe("site-secret");
  });

  it("serves an unsaved render sandboxed, rendered from the form data at its scroll", async () => {
    const res = await render(ownPage, "editor");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toBe("sandbox allow-scripts");
    const html = await res.text();
    expect(html).toContain("<h1>Unsaved Draft title</h1>");
    expect(html).toContain('data-scroll-y="640"');
    expect(site.calls).toMatchObject([{ method: "POST", redirect: "manual" }]);
    expect(JSON.parse(site.calls[0]?.body ?? "{}")).toMatchObject({
      doc: { id: ownPage, title: "Draft title" },
    });
  });

  it("serves the page's files sandboxed, from the site, under a token from the render", async () => {
    // The site asked for `../../nyc/`: the base stays a directory under the asset route.
    const base = assetBase(await (await get(pagePath(ownPage), "editor")).text());
    expect(base.pathname).toMatch(/^\/api\/html-preview\/asset\/[^/]+\/nyc\/$/u);
    site.reset();

    const file = await get(`${new URL("css/app.css", base).pathname.replace(/^\/api/u, "")}?v=2`);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-security-policy")).toBe("sandbox");
    expect(file.headers.get("x-content-type-options")).toBe("nosniff");
    expect(file.headers.get("access-control-allow-origin")).toBe("*");
    expect(file.headers.get("set-cookie")).toBeNull();
    expect(file.headers.get("etag")).toBe('"abc"');
    expect(site.calls).toMatchObject([{ url: `${SITE}/nyc/css/app.css?v=2`, redirect: "manual" }]);
  });

  it("serves the frame's own files without a session", async () => {
    const script = await get("/html-preview/frame/click-to-edit.js");
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(script.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await get("/html-preview/frame/unsaved-edits.js")).status).toBe(404);
    expect((await get("/html-preview/frame/__proto__")).status).toBe(404);
  });
});

describe("the CMS fetches only from the site, never through it", () => {
  it("refuses a file without a valid token, whoever asks", async () => {
    const forged = signAssetToken("another-secret", SITE);
    const expired = signAssetToken(
      booted.payload.secret,
      SITE,
      Date.now() - ASSET_TOKEN_TTL_MS - 1
    );
    const [expires, origin, signature] = signAssetToken(booted.payload.secret, SITE).split(".");
    const [, otherOrigin] = signAssetToken(booted.payload.secret, OTHER_SITE).split(".");
    const tokens = [
      "nope",
      forged,
      expired,
      `${expires}.${origin}.x`,
      `zzzzzzzz.${origin}.${signature}`,
      `${expires}.${otherOrigin}.${signature}`,
    ];
    for (const token of tokens) {
      expect((await get(`/html-preview/asset/${token}/css/app.css`, "admin")).status).toBe(404);
    }
    expect((await get(`/html-preview/pages/${ownPage}/_/admin`, "admin")).status).toBe(404);
    expect(site.calls).toHaveLength(0);
  });

  it("does not serve a page of the site through the asset route", async () => {
    const token = signAssetToken(booted.payload.secret, SITE);
    const page = await get(`/html-preview/asset/${token}/pages/${ownPage}`);
    expect(page.status).toBe(415);
    expect(await page.text()).not.toContain("Saved page");
  });

  it("stops a file that is larger than the asset limit", async () => {
    const token = signAssetToken(booted.payload.secret, SITE);
    const file = await get(`/html-preview/asset/${token}/big`);
    let received = 0;
    await (async () => {
      const reader = file.body?.getReader();
      for (let chunk = await reader?.read(); chunk && !chunk.done; chunk = await reader?.read()) {
        received += chunk.value.length;
      }
    })().catch(() => null);
    expect(received).toBeLessThan(MAX_ASSET_BYTES + 2 * 1024 * 1024);
  });

  it("does not fetch an origin outside siteOrigins", async () => {
    siteUrls.set(ownPage, `${OTHER_SITE}/pages/${ownPage}`);
    const res = await get(pagePath(ownPage), "editor");
    expect(res.status).toBe(502);
    const token = signAssetToken(booted.payload.secret, OTHER_SITE);
    expect((await get(`/html-preview/asset/${token}/secret`)).status).toBe(502);
    expect(site.calls).toHaveLength(0);
  });

  it("does not follow the site's redirects, and does not name the site in the error", async () => {
    siteUrls.set(ownPage, `${SITE}/pages/moved`);
    const res = await get(pagePath(ownPage), "editor");
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain(new URL(SITE).host);

    const token = signAssetToken(booted.payload.secret, SITE);
    const file = await get(`/html-preview/asset/${token}/moved`);
    expect(file.status).toBe(502);
    expect(file.headers.get("location")).toBeNull();
    expect(site.calls.map((call) => call.redirect)).toEqual(["manual", "manual"]);
  });
});
