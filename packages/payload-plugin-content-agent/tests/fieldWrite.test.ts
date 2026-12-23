import { describe, expect, it } from "vitest";
import type { Field } from "payload";
import { fitFields } from "../src/agent/access/fieldWrite.js";

const fields: Field[] = [
  {
    name: "links",
    type: "array",
    fields: [
      { name: "label", type: "text" },
      { name: "url", type: "text" },
    ],
  },
];

const write = async (links: object[], old: object[]) => {
  const data = { links };

  await fitFields(fields, {
    operation: "update",
    req: {} as never,
    id: 1,
    data,
    view: { links: [] },
    stored: { links: [] },
    old: { links: old },
    blocksBySlug: new Map(),
  });

  return data.links;
};

describe("a row without an id that comes back from an older state", () => {
  const old = [{ label: "Docs", url: "/docs" }];

  it("comes back whole when its visible values are the old ones", async () => {
    expect(await write([{ label: "Docs" }], old)).toEqual(old);
  });

  it("stays as it was sent when another row stands in its place", async () => {
    const sent = [{ label: "Prices" }];

    expect(await write(sent, old)).toEqual([{ label: "Prices" }]);
  });
});
