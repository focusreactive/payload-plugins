import { describe, it, expect } from "vitest";
import type { Field } from "payload";
import { DataReconciler } from "../DataReconciler.js";

const LINK = "translatorKitSource";

describe("DataReconciler — which id, link and pair each list row is written with", () => {
  describe("shared rows, paired by id", () => {
    it("passes non-object array items through unchanged", () => {
      const schema: Field[] = [
        { name: "items", type: "array", fields: [{ name: "text", type: "text", localized: true }] },
      ];
      const sourceData = { items: [{ text: "A" }, "raw", 42] };

      const reconciler = new DataReconciler(schema);
      expect(reconciler.reconcile(sourceData, {})).toEqual({
        items: [{ text: "A" }, "raw", 42],
      });
    });

    it("falls back to source for a source element with no id-match in target", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = {
        items: [
          { id: "1", label: "A" },
          { id: "2", label: "B" },
        ],
      };
      const targetData = { items: [{ id: "1", label: "T" }] };

      const reconciler = new DataReconciler(schema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({
        items: [
          { id: "1", label: "T" },
          { id: "2", label: "B" },
        ],
      });
    });

    it("mirrors source when array items carry no id to match on", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = { items: [{ label: "A" }, { label: "B" }] };
      const targetData = { items: [{ label: "T" }, { label: "U" }] };

      const reconciler = new DataReconciler(schema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({
        items: [{ label: "A" }, { label: "B" }],
      });
    });

    it("passes block items with an unknown blockType through unchanged (source as-is, keeps id)", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          blocks: [{ slug: "text", fields: [{ name: "body", type: "text", localized: true }] }],
        },
      ];
      const sourceData = { layout: [{ id: "1", blockType: "ghost", body: "X" }] };

      const reconciler = new DataReconciler(schema);
      expect(reconciler.reconcile(sourceData, {})).toEqual({
        layout: [{ id: "1", blockType: "ghost", body: "X" }],
      });
    });

    it("ignores the target when the source element id is null", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = { items: [{ id: null, label: "A" }] };
      const targetData = { items: [{ id: null, label: "T" }] };

      const reconciler = new DataReconciler(schema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({ items: [{ label: "A" }] });
    });

    it("pairs reordered array items by id (output keeps source order)", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = {
        items: [
          { id: "1", label: "A" },
          { id: "2", label: "B" },
        ],
      };
      const targetData = {
        items: [
          { id: "2", label: "T2" },
          { id: "1", label: "T1" },
        ],
      };

      const reconciler = new DataReconciler(schema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({
        items: [
          { id: "1", label: "T1" },
          { id: "2", label: "T2" },
        ],
      });
    });

    it("drops target elements with no source counterpart", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = { items: [{ id: "1", label: "A" }] };
      const targetData = {
        items: [
          { id: "1", label: "T" },
          { id: "2", label: "Extra" },
        ],
      };

      const reconciler = new DataReconciler(schema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({
        items: [{ id: "1", label: "T" }],
      });
    });
  });

  describe("per-locale rows, paired by link", () => {
    const blocksSchema: Field[] = [
      {
        name: "layout",
        type: "blocks",
        localized: true,
        blocks: [
          { slug: "text", fields: [{ name: "content", type: "text", localized: true }] },
          { slug: "quote", fields: [{ name: "content", type: "text", localized: true }] },
        ],
      },
    ];

    it("pairs reordered blocks by link, keeping the target's order and ids", () => {
      const sourceData = {
        layout: [
          { id: "1", blockType: "text", content: "Hello" },
          { id: "2", blockType: "text", content: "World" },
        ],
      };
      const targetData = {
        layout: [
          { id: "x2", blockType: "text", content: "Welt", [LINK]: "2" },
          { id: "x1", blockType: "text", content: "Hallo", [LINK]: "1" },
        ],
      };

      const reconciler = new DataReconciler(blocksSchema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({
        layout: [
          { id: "x2", blockType: "text", content: "Welt", [LINK]: "2" },
          { id: "x1", blockType: "text", content: "Hallo", [LINK]: "1" },
        ],
      });
    });

    it("never pairs by a shared id: a target row with no link is kept, the source row added beside", () => {
      const sourceData = { layout: [{ id: "1", blockType: "text", content: "Hello" }] };
      const targetData = { layout: [{ id: "1", blockType: "text", content: "Hallo" }] };

      const reconciler = new DataReconciler(blocksSchema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({
        layout: [
          { id: "1", blockType: "text", content: "Hallo" },
          { blockType: "text", content: "Hello", [LINK]: "1" },
        ],
      });
    });

    it("leaves alone a target block of a different type whose link names the source row", () => {
      const sourceData = { layout: [{ id: "1", blockType: "text", content: "Hello" }] };
      const targetData = {
        layout: [{ id: "x1", blockType: "quote", content: "Zitat", [LINK]: "1" }],
      };

      const reconciler = new DataReconciler(blocksSchema);
      expect(reconciler.reconcile(sourceData, targetData)).toEqual({
        layout: [
          { id: "x1", blockType: "quote", content: "Zitat", [LINK]: "1" },
          { blockType: "text", content: "Hello", [LINK]: "1" },
        ],
      });
    });
  });

  describe("id retention by shared-vs-per-locale row (data-loss guard)", () => {
    it("KEEPS id on a non-localized blocks container (shared rows)", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          blocks: [{ slug: "text", fields: [{ name: "content", type: "text", localized: true }] }],
        },
      ];
      const sourceData = { layout: [{ id: "b1", blockType: "text", content: "Hello" }] };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        layout: [{ id: "b1", blockType: "text", content: "Hello" }],
      });
    });

    it("KEEPS id on a non-localized array container (shared rows)", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = { items: [{ id: "a1", label: "One" }] };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        items: [{ id: "a1", label: "One" }],
      });
    });

    it("STRIPS id on a localized blocks container (independent per-locale rows)", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          localized: true,
          blocks: [{ slug: "text", fields: [{ name: "content", type: "text", localized: true }] }],
        },
      ];
      const sourceData = { layout: [{ id: "b1", blockType: "text", content: "Hello" }] };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        layout: [{ blockType: "text", content: "Hello", [LINK]: "b1" }],
      });
    });

    it("STRIPS id on a localized array container", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          localized: true,
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = { items: [{ id: "a1", label: "One" }] };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        items: [{ label: "One", [LINK]: "a1" }],
      });
    });

    it("STRIPS id on a non-localized array nested under a localized blocks ancestor", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          localized: true,
          blocks: [
            {
              slug: "row",
              fields: [
                {
                  name: "items",
                  type: "array",
                  fields: [{ name: "label", type: "text", localized: true }],
                },
              ],
            },
          ],
        },
      ];
      const sourceData = {
        layout: [{ id: "b1", blockType: "row", items: [{ id: "a1", label: "One" }] }],
      };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        layout: [{ blockType: "row", items: [{ label: "One", [LINK]: "a1" }], [LINK]: "b1" }],
      });
    });

    it("STRIPS id under a localized group ancestor", () => {
      const schema: Field[] = [
        {
          name: "panel",
          type: "group",
          localized: true,
          fields: [
            {
              name: "items",
              type: "array",
              fields: [{ name: "label", type: "text", localized: true }],
            },
          ],
        },
      ];
      const sourceData = { panel: { items: [{ id: "a1", label: "One" }] } };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        panel: { items: [{ label: "One", [LINK]: "a1" }] },
      });
    });

    it("STRIPS id under a localized named-tab ancestor", () => {
      const schema: Field[] = [
        {
          type: "tabs",
          tabs: [
            {
              name: "meta",
              localized: true,
              fields: [
                {
                  name: "items",
                  type: "array",
                  fields: [{ name: "label", type: "text", localized: true }],
                },
              ],
            },
          ],
        },
      ];
      const sourceData = { meta: { items: [{ id: "a1", label: "One" }] } };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        meta: { items: [{ label: "One", [LINK]: "a1" }] },
      });
    });

    it("KEEPS id at every level of a deeply-nested all-non-localized tree (Playground shape)", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          blocks: [
            {
              slug: "deepNest",
              fields: [
                {
                  name: "nested",
                  type: "blocks",
                  blocks: [
                    {
                      slug: "inner",
                      fields: [
                        { name: "innerText", type: "text", localized: true },
                        {
                          name: "leaves",
                          type: "blocks",
                          blocks: [
                            {
                              slug: "leaf",
                              fields: [{ name: "deepText", type: "text", localized: true }],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ];
      const sourceData = {
        layout: [
          {
            id: "L1",
            blockType: "deepNest",
            nested: [
              {
                id: "N1",
                blockType: "inner",
                innerText: "inner en",
                leaves: [{ id: "F1", blockType: "leaf", deepText: "deep en" }],
              },
            ],
          },
        ],
      };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        layout: [
          {
            id: "L1",
            blockType: "deepNest",
            nested: [
              {
                id: "N1",
                blockType: "inner",
                innerText: "inner en",
                leaves: [{ id: "F1", blockType: "leaf", deepText: "deep en" }],
              },
            ],
          },
        ],
      });
    });

    it("KEEPS id and merges on a non-localized blocks container with an existing target", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          blocks: [
            {
              slug: "text",
              fields: [
                { name: "content", type: "text", localized: true },
                { name: "style", type: "text", localized: false },
              ],
            },
          ],
        },
      ];
      const sourceData = {
        layout: [{ id: "b1", blockType: "text", content: "Hello", style: "bold" }],
      };
      const targetData = {
        layout: [{ id: "b1", blockType: "text", content: "Existing", style: "" }],
      };

      expect(new DataReconciler(schema).reconcile(sourceData, targetData)).toEqual({
        layout: [{ id: "b1", blockType: "text", content: "Existing", style: "bold" }],
      });
    });

    it("does not copy a source row of an unknown block type into a per-locale list, where its source text would stay untranslated", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          localized: true,
          blocks: [{ slug: "text", fields: [{ name: "content", type: "text", localized: true }] }],
        },
      ];
      const sourceData = { layout: [{ id: "b1", blockType: "ghost", body: "X" }] };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        layout: [],
      });
    });

    it("KEEPS id on a passthrough (unknown blockType) element in a non-localized container", () => {
      const schema: Field[] = [
        {
          name: "layout",
          type: "blocks",
          blocks: [{ slug: "text", fields: [{ name: "content", type: "text", localized: true }] }],
        },
      ];
      const sourceData = { layout: [{ id: "b1", blockType: "ghost", body: "X" }] };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        layout: [{ id: "b1", blockType: "ghost", body: "X" }],
      });
    });

    it("adds no id key when a non-localized element carries no id (guard against id:undefined)", () => {
      const schema: Field[] = [
        {
          name: "items",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ];
      const sourceData = { items: [{ label: "One" }] };

      expect(new DataReconciler(schema).reconcile(sourceData, {})).toEqual({
        items: [{ label: "One" }],
      });
    });
  });
});
