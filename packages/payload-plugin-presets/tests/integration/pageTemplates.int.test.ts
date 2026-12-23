import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Booted,
  boot,
  COPY_TITLE,
  COPYING_TITLE,
  createUser,
  FAILING_TITLE,
  login,
  queriesOfTheLastPage,
  send,
  TENANT_HEADER,
} from "../support/fixture";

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
  await createUser(booted.payload, "users", "author@example.com", ["author"]);
  await createUser(booted.payload, "users", "admin@example.com", ["admin"]);
  callers.editor = await login(booted, "users", "editor@example.com");
  callers.viewer = await login(booted, "users", "viewer@example.com");
  callers.author = await login(booted, "users", "author@example.com");
  callers.admin = await login(booted, "users", "admin@example.com");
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

  it("keeps only the captured fields when content is patched alone", async () => {
    const created = await save("editor", TEMPLATE);
    const { doc } = (await created.json()) as { doc: { id: number } };
    const response = await booted.request(
      `/page-templates/${doc.id}`,
      send({ content: { ...TEMPLATE.content, title: "x" } }, callers.editor)
    );
    expect(response.status).toBe(200);
    const { doc: patched } = (await response.json()) as {
      doc: { content: Record<string, unknown> };
    };
    expect(patched.content).not.toHaveProperty("title");
  });

  it("leaves a missing collection to the field validation", async () => {
    const { collection: _, ...withoutCollection } = TEMPLATE;
    const response = await save("editor", withoutCollection);
    expect(response.status).toBe(400);
    const { errors } = (await response.json()) as {
      errors: { data?: { errors?: { path: string }[] } }[];
    };
    expect(errors[0]?.data?.errors?.map(({ path }) => path)).toContain("collection");
  });
});

interface PageRow {
  id: string;
  blockType: string;
  heading?: string;
  script?: string | null;
  variant?: string | null;
  items?: { id: string; label: string }[];
  children?: { id: string; blockType: string }[];
}

interface Page {
  id: number;
  title?: string;
  hero?: PageRow[];
  layout?: PageRow[];
}

const templateWith = async (content: unknown) => {
  const response = await save("editor", { ...TEMPLATE, content });
  const { doc } = (await response.json()) as { doc: { id: number } };
  return doc.id;
};

const storeRaw = (id: number, data: Record<string, unknown>) =>
  booted.payload.db.updateOne({ collection: "page-templates", id, data, req: {} });

const createPage = (query: string, who = "editor", body: Record<string, unknown> = {}) =>
  booted.request(`/pages?draft=true&${query}`, send(body, callers[who], "POST"));

const createdPage = async (query: string, who = "editor") => {
  const response = await createPage(query, who);
  expect(response.status).toBe(201);
  const { doc } = (await response.json()) as { doc: Page };
  return doc;
};

const idsOf = (rows: PageRow[] = []) =>
  rows.flatMap((row) => [row.id, ...(row.items ?? []).map(({ id }) => id)]);

describe("creating a document from a page template", () => {
  it("fills the captured fields with the rows of the asked locale", async () => {
    const id = await templateWith(TEMPLATE.content);
    const page = await createdPage(`pageTemplate=${id}&locale=es`);
    expect(page.hero).toMatchObject([{ blockType: "heroBanner", heading: "Hola" }]);
    expect(page.layout).toMatchObject([{ blockType: "cards", items: [{ label: "One" }] }]);
  });

  it("falls back to the rows of the default locale", async () => {
    const id = await templateWith(TEMPLATE.content);
    const page = await createdPage(`pageTemplate=${id}`);
    expect(page.hero).toMatchObject([{ blockType: "heroBanner", heading: "Hi" }]);
  });

  it("gives every created row a fresh id", async () => {
    const id = await templateWith(TEMPLATE.content);
    await storeRaw(id, {
      content: {
        ...TEMPLATE.content,
        layout: [
          {
            id: "template-row",
            blockType: "cards",
            items: [{ id: "template-item", label: "One" }],
          },
        ],
      },
    });
    const first = await createdPage(`pageTemplate=${id}`);
    const second = await createdPage(`pageTemplate=${id}`);
    const firstIds = idsOf(first.layout);
    expect(firstIds).toHaveLength(2);
    expect(firstIds).not.toContain("template-row");
    expect(firstIds).not.toContain("template-item");
    expect(idsOf(second.layout).some((rowId) => firstIds.includes(rowId))).toBe(false);
  });

  it("drops the blocks the collection no longer allows, at any depth", async () => {
    const id = await templateWith({
      layout: [
        {
          blockType: "cards",
          items: [{ label: "One" }],
          children: [{ blockType: "card", text: "Kept" }, { blockType: "gone" }],
        },
        { blockType: "gone", heading: "x" },
      ],
    });
    const page = await createdPage(`pageTemplate=${id}`);
    expect(page.layout).toHaveLength(1);
    expect(page.layout?.[0]?.children).toMatchObject([{ blockType: "card", text: "Kept" }]);
  });

  it.each(["999999", "not-an-id", "1.5", "1e400", "0x10", " 5 ", "-3"])(
    "ignores a template that cannot be found: %s",
    async (id) => {
      const page = await createdPage(`pageTemplate=${id}`);
      expect(page.layout ?? []).toEqual([]);
    }
  );

  it("ignores a template of another collection", async () => {
    const id = await templateWith(TEMPLATE.content);
    await storeRaw(id, { collection: "media" });
    const page = await createdPage(`pageTemplate=${id}`);
    expect(page.layout ?? []).toEqual([]);
  });

  it("ignores a template the user may not read", async () => {
    const id = await templateWith(TEMPLATE.content);
    const page = await createdPage(`pageTemplate=${id}`, "author");
    expect(page.layout ?? []).toEqual([]);
  });

  it("leaves an update alone", async () => {
    const id = await templateWith(TEMPLATE.content);
    const page = await createdPage("");
    const response = await booted.request(
      `/pages/${page.id}?draft=true&pageTemplate=${id}`,
      send({ title: "Renamed" }, callers.editor)
    );
    expect(response.status).toBe(200);
    const { doc } = (await response.json()) as { doc: Page };
    expect(doc.layout ?? []).toEqual([]);
  });

  it("keeps the query of the create as it was", async () => {
    const id = await templateWith(TEMPLATE.content);
    await createdPage(`pageTemplate=${id}`);
    expect(queriesOfTheLastPage.afterChange).toEqual(queriesOfTheLastPage.beforeValidate);
  });

  it("leaves a template alone when asked for every locale at once", async () => {
    const id = await templateWith(TEMPLATE.content);
    const page = await createdPage(`pageTemplate=${id}&locale=all`);
    expect(page.layout ?? []).toEqual([]);
  });

  it.each([
    ["missing", "editor", async () => "999999"],
    ["unreadable", "author", async () => String(await templateWith(TEMPLATE.content))],
  ])("keeps the create in one transaction when the template is %s", async (_, who, idOf) => {
    const response = await createPage(`pageTemplate=${await idOf()}`, who, {
      title: FAILING_TITLE,
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
    const { totalDocs } = await booted.payload.count({
      collection: "pages",
      where: { title: { equals: FAILING_TITLE } },
    });
    expect(totalDocs).toBe(0);
  });

  it("lets the field access of the collection decide on the template rows", async () => {
    const id = await templateWith({
      layout: [{ blockType: "hero", heading: "Hi", script: "<script>alert(1)</script>" }],
    });
    const byEditor = await createdPage(`pageTemplate=${id}`, "editor");
    const byAdmin = await createdPage(`pageTemplate=${id}`, "admin");
    expect(byEditor.layout?.[0]).toMatchObject({ heading: "Hi" });
    expect(byEditor.layout?.[0]?.script ?? undefined).toBeUndefined();
    expect(byAdmin.layout?.[0]).toMatchObject({ script: "<script>alert(1)</script>" });
  });

  it("gives the template rows the default values of their fields", async () => {
    const id = await templateWith({ layout: [{ blockType: "hero", heading: "Hi" }] });
    const page = await createdPage(`pageTemplate=${id}`);
    expect(page.layout?.[0]).toMatchObject({ heading: "Hi", variant: "plain" });
  });

  it("applies the template to the asked document only", async () => {
    const id = await templateWith(TEMPLATE.content);
    const response = await createPage(`pageTemplate=${id}`, "editor", { title: COPYING_TITLE });
    expect(response.status).toBe(201);
    const { docs } = await booted.payload.find({
      collection: "pages",
      draft: true,
      where: { title: { in: [COPYING_TITLE, COPY_TITLE] } },
    });
    const byTitle = Object.fromEntries(docs.map((doc) => [doc.title, doc as unknown as Page]));
    expect(byTitle[COPYING_TITLE]?.layout).toHaveLength(1);
    expect(byTitle[COPY_TITLE]?.layout ?? []).toEqual([]);
  });

  it("leaves a duplicate alone", async () => {
    const id = await templateWith(TEMPLATE.content);
    const original = await createdPage("");
    const response = await booted.request(
      `/pages/${original.id}/duplicate?draft=true&pageTemplate=${id}`,
      send({}, callers.editor, "POST")
    );
    expect(response.status).toBeLessThan(300);
    const { doc } = (await response.json()) as { doc: Page };
    expect(doc.layout ?? []).toEqual([]);
  });
});

describe("creating a document from a page template of a tenant", () => {
  const CALLER_ROWS = [{ blockType: "hero", heading: "Own" }];
  let templateOfTenant: number;
  let tenants: number[];

  beforeAll(async () => {
    const one = await booted.payload.create({ collection: "tenants", data: { name: "one" } });
    const two = await booted.payload.create({ collection: "tenants", data: { name: "two" } });
    tenants = [one.id as number, two.id as number];
    const response = await save("editor", {
      name: "Landing of one",
      collection: "landings",
      content: { layout: [{ blockType: "hero", heading: "From the template" }] },
      tenant: tenants[0],
    });
    const { doc } = (await response.json()) as { doc: { id: number } };
    templateOfTenant = doc.id;
  });

  const createLanding = async (tenant: number, body: Record<string, unknown>) => {
    const response = await booted.request(
      `/landings?pageTemplate=${templateOfTenant}`,
      send(body, { ...callers.editor, [TENANT_HEADER]: String(tenant) }, "POST")
    );
    expect(response.status).toBe(201);
    const { doc } = (await response.json()) as { doc: Page };
    return doc;
  };

  it("applies a template of the tenant the document gets by default", async () => {
    const landing = await createLanding(tenants[0] as number, {});
    expect(landing.layout).toMatchObject([{ heading: "From the template" }]);
  });

  it("leaves the rows of a document of another tenant as they were", async () => {
    const landing = await createLanding(tenants[1] as number, { layout: CALLER_ROWS });
    expect(landing.layout).toMatchObject(CALLER_ROWS);
  });

  it("goes by the tenant the create names over the default one", async () => {
    const landing = await createLanding(tenants[0] as number, {
      tenant: tenants[1],
      layout: CALLER_ROWS,
    });
    expect(landing.layout).toMatchObject(CALLER_ROWS);
  });
});
