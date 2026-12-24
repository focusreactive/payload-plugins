import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Booted, boot, createUser, login, send } from "../support/fixture";

const HOSTILE =
  '<p>Kept <strong>bold</strong></p><script>alert(1)</script><img src="x" onerror="alert(2)">' +
  '<a href="javascript:alert(3)">bad</a><a href="https://example.com/?a=1&amp;b=2" target="_blank">good</a>' +
  '<p onclick="alert(4)">after</p>';

let booted: Booted;
let pageId: number | string;
let editor: Record<string, string>;
let admin: Record<string, string>;
let customer: Record<string, string>;

const readPage = async (headers: Record<string, string> = {}) =>
  (
    (await (await booted.request(`/pages/${pageId}?depth=0`, { headers })).json()) as {
      settings: unknown;
    }
  ).settings;

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "users", "admin@example.com", ["admin"]);
  await createUser(payload, "users", "editor@example.com", ["editor"]);
  await createUser(payload, "customers", "customer@example.com");
  admin = await login(booted, "users", "admin@example.com");
  editor = await login(booted, "users", "editor@example.com");
  customer = await login(booted, "customers", "customer@example.com");

  await payload.create({
    collection: "media",
    data: { filename: "private.png", alt: "internal only" },
  });
  await payload.updateGlobal({
    slug: "json-form",
    data: {
      shared: [
        {
          name: "promo",
          type: "group",
          fields: [
            { name: "headline", type: "text", value: "" },
            { name: "code", type: "text", value: "library-default" },
          ],
        },
      ],
    },
  });
  const page = await payload.create({
    collection: "pages",
    data: {
      title: "Home",
      settings: [
        {
          name: "hero",
          type: "group",
          fields: [
            { name: "title", type: "text", value: "Hello" },
            { name: "draft", type: "text", value: "not yet", hidden: true },
            { name: "image", type: "upload", value: "/api/media/file/private.png" },
          ],
        },
        {
          name: "promo",
          type: "group",
          source: "promo",
          fields: [{ name: "headline", type: "text", value: "Sale" }],
        },
      ],
    },
  });
  pageId = page.id;
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("reading a form", () => {
  it("gives a panel user the typed form", async () => {
    const settings = (await readPage(editor)) as { name: string; type: string }[];

    expect(settings.map((node) => node.type)).toEqual(["group", "group"]);
  });

  it("gives a user of another auth collection plain values without hidden fields", async () => {
    const settings = (await readPage(customer)) as Record<string, Record<string, unknown>>;

    expect(settings.hero).toEqual({ title: "Hello", image: "/api/media/file/private.png" });
  });

  it("leaves an upload the reader may not read as its url", async () => {
    const settings = (await readPage()) as Record<string, Record<string, unknown>>;

    expect(settings.hero.image).toBe("/api/media/file/private.png");
  });

  it("does not hand a reader the shared section when they may not read the library", async () => {
    const anonymous = (await readPage()) as Record<string, Record<string, unknown>>;
    const panel = (await readPage(editor)) as { name: string; fields: { name: string }[] }[];

    expect(anonymous.promo).toEqual({ headline: "Sale" });
    expect(panel[1].fields.map((field) => field.name)).toEqual(["headline", "code"]);
  });

  it("follows the library on a Local API read that has access off", async () => {
    const page = await booted.payload.findByID({ collection: "pages", id: pageId, depth: 0 });
    const promo = (page.settings as { name: string; fields: { value: unknown }[] }[])[1];

    expect(promo.fields.map((field) => field.value)).toEqual(["Sale", "library-default"]);
  });
});

describe("rich text in a form", () => {
  it("is stored and returned without script, handlers or script urls", async () => {
    const settings = [{ name: "body", type: "richText", value: HOSTILE }];
    const saved = await booted.request(`/pages/${pageId}`, send({ settings }, admin));
    expect(saved.status).toBe(200);

    const stored = await booted.payload.findByID({ collection: "pages", id: pageId, depth: 0 });
    const typed = await readPage(admin);
    const flat = await readPage();

    for (const value of [
      JSON.stringify(stored.settings),
      JSON.stringify(typed),
      JSON.stringify(flat),
    ]) {
      expect(value).not.toMatch(/<script|onerror|onclick|javascript:/iu);
    }
    expect((flat as { body: string }).body).toBe(
      '<p>Kept <strong>bold</strong></p><a>bad</a><a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">good</a><p>after</p>'
    );
  });
});

describe("the plugin's global", () => {
  it("refuses anonymous callers and users of another auth collection", async () => {
    const data = { shared: [] };

    expect((await booted.request("/globals/json-form", send(data, {}, "POST"))).status).toBe(403);
    expect((await booted.request("/globals/json-form", send(data, customer, "POST"))).status).toBe(
      403
    );
    expect((await booted.request("/globals/json-form")).status).toBe(403);
  });

  it("lets an editor fill in the library but not change its shape", async () => {
    const current = (await (
      await booted.request("/globals/json-form", { headers: editor })
    ).json()) as {
      shared: { fields: { name: string; value: unknown }[] }[];
    };
    const filled = structuredClone(current.shared);
    filled[0].fields[0].value = "Default headline";
    const reshaped = structuredClone(current.shared);
    reshaped[0].fields.push({ name: "extra", value: "" } as never);

    const fill = await booted.request(
      "/globals/json-form",
      send({ shared: filled }, editor, "POST")
    );
    const reshape = await booted.request(
      "/globals/json-form",
      send({ shared: reshaped }, editor, "POST")
    );

    expect(fill.status).toBe(200);
    expect(reshape.status).toBe(403);
  });
});
