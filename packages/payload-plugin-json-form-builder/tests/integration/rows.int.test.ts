import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Booted, boot } from "../support/fixture";

type Node = Record<string, unknown>;

const first: Node[] = [
  {
    name: "settings",
    type: "collapsible",
    fields: [
      { name: "color", type: "text", value: "#fff" },
      { name: "url", type: "text", value: "/a" },
    ],
  },
];

const other: Node[] = [
  {
    name: "settings",
    type: "collapsible",
    fields: [
      { name: "color", type: "text", value: "#000" },
      { name: "logo", type: "upload", value: "b.svg" },
    ],
  },
];

let booted: Booted;

beforeAll(async () => {
  booted = await boot();
});

afterAll(async () => {
  await booted.cleanup();
});

const create = (data: Record<string, unknown>) =>
  booted.payload.create({ collection: "pages", data, depth: 0, overrideAccess: true });

describe("a json field in the rows of an array", () => {
  it("takes the first row's form on save, keeping each row's values", async () => {
    const page = await create({ cards: [{ settings: first }, { settings: other }, {}] });
    const [, second, third] = page.cards as { settings: Node[] }[];

    expect(second.settings).toEqual([
      {
        name: "settings",
        type: "collapsible",
        fields: [
          { name: "color", type: "text", value: "#000" },
          { name: "url", type: "text", value: "" },
        ],
      },
    ]);
    expect(third.settings).toEqual([
      {
        name: "settings",
        type: "collapsible",
        fields: [
          { name: "color", type: "text", value: "" },
          { name: "url", type: "text", value: "" },
        ],
      },
    ]);
  });

  it("leaves the first row as it is", async () => {
    const page = await create({ cards: [{ settings: other }, { settings: first }] });
    expect((page.cards as { settings: Node[] }[])[0].settings).toEqual(other);
  });

  it("does not reach into blocks, which hold forms of their own", async () => {
    const page = await create({
      blocks: [
        { blockType: "card", settings: first },
        { blockType: "card", settings: other },
      ],
    });
    expect((page.blocks as { settings: Node[] }[])[1].settings).toEqual(other);
  });
});
