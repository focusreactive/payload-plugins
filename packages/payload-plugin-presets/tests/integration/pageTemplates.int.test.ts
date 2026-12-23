import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Booted, boot, createUser, login, send } from "../support/fixture";

let booted: Booted;
const callers: Record<string, Record<string, string>> = {};

const TEMPLATE = {
  name: "Landing",
  collection: "pages",
  content: {
    hero: {
      en: [{ blockType: "heroBanner", heading: "Hi" }],
      es: [{ blockType: "heroBanner", heading: "Hola" }],
    },
    layout: [{ blockType: "cards", items: [{ label: "One" }] }],
    title: "not captured",
  },
};

beforeAll(async () => {
  booted = await boot();
  await createUser(booted.payload, "users", "editor@example.com", ["editor"]);
  await createUser(booted.payload, "users", "viewer@example.com", ["viewer"]);
  callers.editor = await login(booted, "users", "editor@example.com");
  callers.viewer = await login(booted, "users", "viewer@example.com");
});

afterAll(async () => {
  await booted?.cleanup();
});

const save = (who: string, body: unknown) =>
  booted.request("/page-templates", send(body, callers[who], "POST"));

const savedContent = async (body: unknown) => {
  const response = await save("editor", body);
  expect(response.status).toBe(201);
  const { doc } = (await response.json()) as { doc: { content: Record<string, unknown> } };
  return doc.content;
};

describe("the page templates collection", () => {
  it("stores only the captured fields of the collection", async () => {
    expect(await savedContent(TEMPLATE)).toEqual({
      hero: TEMPLATE.content.hero,
      layout: TEMPLATE.content.layout,
    });
  });

  it("drops the rows of a locale the config does not know", async () => {
    const content = await savedContent({
      ...TEMPLATE,
      content: {
        ...TEMPLATE.content,
        hero: { ...TEMPLATE.content.hero, fr: [{ blockType: "heroBanner", heading: "Salut" }] },
      },
    });
    expect(content.hero).toEqual(TEMPLATE.content.hero);
  });

  it("refuses a collection outside the option", async () => {
    const response = await save("editor", { ...TEMPLATE, collection: "media" });
    expect(response.status).toBe(400);
  });

  it("lets the policy decide who saves templates", async () => {
    expect((await save("viewer", TEMPLATE)).status).toBe(403);
    expect((await booted.request("/page-templates", { headers: callers.viewer })).status).toBe(200);
  });

  it("is registered by the pageTemplates option", () => {
    expect(booted.payload.collections["page-templates"]).toBeDefined();
  });
});
