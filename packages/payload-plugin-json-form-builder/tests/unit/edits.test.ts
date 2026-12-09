import { describe, expect, it } from "vitest";

import { conformed } from "../../src/field/edits";
import type { TypedRoot } from "../../src/field/typedJson";

const shape: TypedRoot = [
  {
    name: "settings",
    type: "collapsible",
    fields: [
      { name: "color", type: "text", value: "#fff" },
      {
        name: "logos",
        type: "array",
        rows: [[{ name: "image", type: "upload", value: "a.svg" }]],
      },
    ],
  },
];

describe("a row put in another row's form", () => {
  it("keeps its own values and gets the new fields empty", () => {
    const own: TypedRoot = [
      {
        name: "settings",
        type: "collapsible",
        fields: [
          { name: "color", type: "text", value: "#000" },
          { name: "gone", type: "text", value: "x" },
        ],
      },
    ];

    expect(conformed(shape, own)).toEqual([
      {
        name: "settings",
        type: "collapsible",
        fields: [
          { name: "color", type: "text", value: "#000" },
          {
            name: "logos",
            type: "array",
            fields: [{ name: "image", type: "upload", value: "" }],
            rows: [],
          },
        ],
      },
    ]);
  });

  it("takes the whole form, empty, when it holds nothing", () => {
    const [settings] = conformed(shape, []) as unknown as [{ fields: Record<string, unknown>[] }];
    expect(settings.fields[0]).toEqual({ name: "color", type: "text", value: "" });
    expect(settings.fields[1]).toMatchObject({ rows: [], fields: [{ name: "image", value: "" }] });
  });

  it("keeps the form of a list it empties", () => {
    const own: TypedRoot = [
      {
        name: "settings",
        type: "collapsible",
        fields: [{ name: "logos", type: "array", rows: [] }],
      },
    ];
    const [settings] = conformed(shape, own) as unknown as [{ fields: Record<string, unknown>[] }];
    expect(settings.fields[1]).toMatchObject({ rows: [], fields: [{ name: "image" }] });
  });
});
