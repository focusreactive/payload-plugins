import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { type Booted, boot, createUser, login, send } from "../support/fixture";

type Node = Record<string, unknown>;

const LOGOS: Node = {
  name: "logos",
  type: "collapsible",
  fields: [
    { name: "color", type: "text", value: "#fef502" },
    { name: "note", type: "text", value: "fixed", readOnly: true },
    { name: "items", type: "array", rows: [[{ name: "url", type: "text", value: "/a" }]] },
  ],
};

const blankLogos = (): Node => ({
  name: "logos",
  type: "collapsible",
  fields: [
    { name: "color", type: "text", value: "" },
    { name: "note", type: "text", value: "", readOnly: true },
    { name: "items", type: "array", rows: [] },
  ],
});

let booted: Booted;
let pageId: number | string;
let ids: string[];
let editor: Record<string, string>;

const sendBody = (body: Node) => send(body, editor);

const patch = (dates: unknown, headers: Record<string, string>) =>
  booted.request(`/pages/${pageId}?depth=0`, send({ dates }, headers));

const stored = async () =>
  (await booted.payload.findByID({ collection: "pages", id: pageId, depth: 0 })).dates as Node[];

const rows = (second: unknown) => [
  { id: ids?.[0], settings: [structuredClone(LOGOS)] },
  { id: ids?.[1], settings: second },
];

beforeAll(async () => {
  booted = await boot();
  await createUser(booted.payload, "users", "editor@example.com", ["editor"]);
  editor = await login(booted, "users", "editor@example.com");
});

beforeEach(async () => {
  const page = await booted.payload.create({
    collection: "pages",
    data: {
      title: "Home",
      dates: [{ settings: [structuredClone(LOGOS)] }, { settings: [] }],
    },
  });
  pageId = page.id;
  ids = (page.dates as Node[]).map((row) => row.id as string);
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("an editor in a row of a list", () => {
  it("attaches a section another row already has", async () => {
    const response = await patch(rows([blankLogos()]), editor);

    expect(response.status).toBe(200);
    expect((await stored())[1].settings).toEqual([blankLogos()]);
  });

  it("fills in the section after attaching it", async () => {
    const filled = blankLogos();
    (filled.fields as Node[])[0].value = "#43ff01";

    const response = await patch(rows([filled]), editor);

    expect(response.status).toBe(200);
  });

  it("duplicates a row with its values", async () => {
    const response = await patch([...rows([]), { settings: [structuredClone(LOGOS)] }], editor);

    expect(response.status).toBe(200);
  });

  it("attaches a sibling's section after moving its row", async () => {
    const [first, second] = rows([blankLogos()]);
    const response = await patch([second, first], editor);

    expect(response.status).toBe(200);
  });

  it("finds the sibling by row id, not by position", async () => {
    await booted.payload.update({
      collection: "pages",
      id: pageId,
      data: {
        dates: [
          { id: ids[0], settings: [] },
          { id: ids[1], settings: [structuredClone(LOGOS)] },
        ],
      },
    });
    const response = await patch(
      [
        { id: ids[1], settings: [] },
        { id: ids[0], settings: [blankLogos()] },
      ],
      editor
    );

    expect(response.status).toBe(200);
  });

  it("cannot attach a section no row has", async () => {
    const response = await patch(rows([{ ...blankLogos(), name: "other" }]), editor);

    expect(response.status).toBe(403);
  });

  it("cannot attach a section with fields of its own", async () => {
    const changed = blankLogos();
    (changed.fields as Node[]).push({ name: "extra", type: "text", value: "" });

    const response = await patch(rows([changed]), editor);

    expect(response.status).toBe(403);
  });

  it("finds the enclosing rows by id after reordering them", async () => {
    const page = await booted.payload.create({
      collection: "pages",
      data: {
        title: "Days",
        days: [
          { slots: [{ settings: [structuredClone(LOGOS)] }, { settings: [] }] },
          { slots: [{ settings: [] }, { settings: [] }] },
        ],
      },
    });
    const [first, second] = page.days as Node[];
    const slots = (day: Node) => (day.slots as Node[]).map((slot) => ({ ...slot }));
    const sendTo = (attachTo: Node) => {
      const days = [
        { id: second.id, slots: slots(second) },
        { id: first.id, slots: slots(first) },
      ];
      const day = days.find((entry) => entry.id === attachTo.id) as { slots: Node[] };
      day.slots[1].settings = [blankLogos()];
      return booted.request(`/pages/${page.id}?depth=0`, sendBody({ days }));
    };

    expect((await sendTo(first)).status).toBe(200);
    expect((await sendTo(second)).status).toBe(403);
  });
});

describe("a color", () => {
  it("is refused when it is not #rrggbb", async () => {
    await expect(
      booted.payload.create({
        collection: "pages",
        data: { title: "Bad", settings: [{ name: "c", type: "color", value: "red;x" }] },
      })
    ).rejects.toThrow();
  });
});
