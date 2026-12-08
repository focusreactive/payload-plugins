import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { type Booted, boot, createUser, login, send } from "../support/fixture";

type Node = Record<string, unknown>;

const FORM: Node[] = [
  {
    name: "hero",
    type: "collapsible",
    fields: [
      { name: "title", type: "text", value: "Hello" },
      { name: "note", type: "richText", value: "<p>Set by the builder</p>", readOnly: true },
    ],
  },
  {
    name: "links",
    type: "array",
    rows: [
      [
        { name: "label", type: "text", value: "One" },
        { name: "fixed", type: "text", value: "kept", readOnly: true },
      ],
    ],
  },
  { name: "footer", type: "group", fields: [{ name: "copy", type: "text", value: "c" }] },
  {
    name: "locked",
    type: "group",
    readOnly: true,
    fields: [{ name: "x", type: "text", value: "1" }],
  },
];

const clone = (): Node[] => structuredClone(FORM);
const section = (form: Node[], name: string) => form.find((node) => node.name === name) as Node;
const fieldsOf = (node: Node) => node.fields as Node[];

let booted: Booted;
let pageId: number | string;
let editor: Record<string, string>;
let admin: Record<string, string>;
let viewer: Record<string, string>;
let editorId: number | string;

const patch = (settings: unknown, headers: Record<string, string>) =>
  booted.request(`/pages/${pageId}?depth=0`, send({ settings }, headers));

const stored = async () =>
  (await booted.payload.findByID({ collection: "pages", id: pageId, depth: 0 })).settings;

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "users", "admin@example.com", ["admin"]);
  editorId = (await createUser(payload, "users", "editor@example.com", ["editor"])).id;
  await createUser(payload, "users", "viewer@example.com", ["viewer"]);
  admin = await login(booted, "users", "admin@example.com");
  editor = await login(booted, "users", "editor@example.com");
  viewer = await login(booted, "users", "viewer@example.com");
});

beforeEach(async () => {
  const page = await booted.payload.create({
    collection: "pages",
    data: { title: "Home", settings: clone() },
  });
  pageId = page.id;
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("a user who may edit the document but not build forms", () => {
  it("fills in a value", async () => {
    const form = clone();
    fieldsOf(section(form, "hero"))[0].value = "Changed";

    const response = await patch(form, editor);

    expect(response.status).toBe(200);
    expect(fieldsOf(section((await stored()) as Node[], "hero"))[0].value).toBe("Changed");
  });

  it("hides, reorders and deletes sections the form lets them delete", async () => {
    const form = clone().filter((node) => node.name !== "footer");
    section(form, "hero").hidden = true;
    form.reverse();

    expect((await patch(form, editor)).status).toBe(200);
    expect(((await stored()) as Node[]).map((node) => node.name)).toEqual([
      "locked",
      "links",
      "hero",
    ]);
  });

  it("adds a blank row and duplicates a row of a list", async () => {
    const form = clone();
    const links = section(form, "links");
    const [first] = links.rows as Node[][];
    links.rows = [
      first,
      [
        { name: "label", type: "text", value: "" },
        { name: "fixed", type: "text", value: "", readOnly: true },
      ],
      structuredClone(first),
    ];

    expect((await patch(form, editor)).status).toBe(200);
    expect((section((await stored()) as Node[], "links").rows as unknown[]).length).toBe(3);
  });

  it.each([
    ["adds a section", (form: Node[]) => form.push({ name: "extra", type: "text", value: "x" })],
    [
      "renames a section",
      (form: Node[]) => {
        section(form, "footer").name = "bottom";
      },
    ],
    [
      "makes a field read-only",
      (form: Node[]) => {
        fieldsOf(section(form, "hero"))[0].readOnly = true;
      },
    ],
    [
      "makes a field required",
      (form: Node[]) => {
        fieldsOf(section(form, "hero"))[0].required = true;
      },
    ],
    [
      "turns a text field into rich text",
      (form: Node[]) => {
        fieldsOf(section(form, "hero"))[0].type = "richText";
      },
    ],
    [
      "adds a field inside a section",
      (form: Node[]) => {
        fieldsOf(section(form, "footer")).push({ name: "more", type: "text", value: "" });
      },
    ],
    [
      "writes into a read-only field",
      (form: Node[]) => {
        fieldsOf(section(form, "hero"))[1].value = '<img src="x" onerror="alert(1)">';
      },
    ],
    [
      "writes into a read-only section",
      (form: Node[]) => {
        fieldsOf(section(form, "locked"))[0].value = "2";
      },
    ],
    [
      "deletes a read-only section",
      (form: Node[]) => {
        form.splice(form.indexOf(section(form, "locked")), 1);
      },
    ],
    [
      "makes a section follow a shared one",
      (form: Node[]) => {
        section(form, "footer").source = "footer";
      },
    ],
    [
      "adds a row with a field the list does not have",
      (form: Node[]) => {
        (section(form, "links").rows as Node[][]).push([
          { name: "label", type: "text", value: "" },
          { name: "fixed", type: "text", value: "", readOnly: true },
          { name: "html", type: "richText", value: "<script>alert(1)</script>", readOnly: true },
        ]);
      },
    ],
    [
      "adds a row that fills a read-only field",
      (form: Node[]) => {
        (section(form, "links").rows as Node[][]).push([
          { name: "label", type: "text", value: "" },
          { name: "fixed", type: "text", value: "mine", readOnly: true },
        ]);
      },
    ],
    [
      "duplicates a section",
      (form: Node[]) => {
        form.push(structuredClone(section(form, "footer")));
      },
    ],
  ])("is refused when the request %s", async (_, edit) => {
    const form = clone();
    edit(form);

    const response = await patch(form, editor);

    expect(response.status).toBe(403);
    expect(await stored()).toEqual(FORM);
  });

  it("is refused when the request replaces the form with plain json", async () => {
    expect((await patch({ anything: true }, editor)).status).toBe(403);
    expect(await stored()).toEqual(FORM);
  });

  it("is refused through the Local API as that user", async () => {
    const form = clone();
    form.push({ name: "extra", type: "text", value: "x" });
    const user = await booted.payload.findByID({ collection: "users", id: editorId });

    await expect(
      booted.payload.update({
        collection: "pages",
        id: pageId,
        data: { settings: form },
        user,
        overrideAccess: false,
      })
    ).rejects.toMatchObject({ status: 403 });
    expect(await stored()).toEqual(FORM);
  });

  it("creates a document with an empty form but not with a form of their own", async () => {
    const empty = await booted.request("/pages", send({ title: "New" }, editor, "POST"));
    const built = await booted.request(
      "/pages",
      send({ title: "New", settings: clone() }, editor, "POST")
    );

    expect(empty.status).toBe(201);
    expect(built.status).toBe(403);
  });

  it("saves the document when the request leaves the form out", async () => {
    const response = await booted.request(`/pages/${pageId}`, send({ title: "Renamed" }, editor));

    expect(response.status).toBe(200);
    expect(await stored()).toEqual(FORM);
  });
});

describe("a user who may build forms", () => {
  it("adds a section and changes the form", async () => {
    const form = clone();
    form.push({ name: "extra", type: "text", value: "x" });
    fieldsOf(section(form, "hero"))[0].required = true;

    expect((await patch(form, admin)).status).toBe(200);
    expect(await stored()).toEqual(form);
  });
});

describe("a user without update access", () => {
  it("cannot change a value", async () => {
    const form = clone();
    fieldsOf(section(form, "hero"))[0].value = "Changed";

    expect((await patch(form, viewer)).status).toBe(403);
  });
});

describe("a Local API create without a user", () => {
  it("is refused a form of its own when access checks are on", async () => {
    await expect(
      booted.payload.create({
        collection: "open-pages",
        data: { settings: clone() },
        overrideAccess: false,
      })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("may set a form of its own when access checks are off", async () => {
    const created = await booted.payload.create({
      collection: "open-pages",
      data: { settings: clone() },
    });

    expect(created.settings).toEqual(FORM);
  });
});
