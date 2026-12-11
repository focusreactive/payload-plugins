import { describe, expect, it } from "vitest";

import { type ConfiguredField, collectionPresentation } from "../collectionPresentation.js";
import { documentTree } from "../documentTree.js";

const text = (name: string, over: Partial<ConfiguredField> = {}): ConfiguredField => {
  return {
    name,
    type: "text",
    localized: true,
    ...over,
  };
};

const treeOf = (fields: ConfiguredField[], document: Record<string, unknown>) => {
  return documentTree({
    document,
    schema: fields,
    presentation: collectionPresentation({ fields }),
  });
};

const leaf = (address: string, label: string) => {
  return {
    kind: "leaf",
    label,
    address,
    required: false,
  };
};

describe("the document's translatable shape", () => {
  it("names each leaf by its label, with the config's required flag", () => {
    const fields = [text("title", { required: true }), text("summary")];

    expect(treeOf(fields, { title: "Hello", summary: "Short" })).toStrictEqual([
      { kind: "leaf", label: "Title", address: "title", required: true },
      { kind: "leaf", label: "Summary", address: "summary", required: false },
    ]);
  });

  it("leaves out a leaf the source has no text for, so the tree matches what a run can do", () => {
    const fields = [text("title"), text("summary")];

    expect(treeOf(fields, { title: "Hello", summary: "   " })).toStrictEqual([
      { kind: "leaf", label: "Title", address: "title", required: false },
    ]);
  });

  it("leaves out a leaf the read never produced, as with a field the caller may not see", () => {
    const fields = [text("title"), text("secret")];

    expect(treeOf(fields, { title: "Hello" })).toStrictEqual([
      { kind: "leaf", label: "Title", address: "title", required: false },
    ]);
  });

  it("nests a group's leaves under the group, and drops a group left with none", () => {
    const fields: ConfiguredField[] = [
      { name: "seo", type: "group", localized: true, fields: [text("title")] },
      { name: "legal", type: "group", localized: true, fields: [text("notice")] },
    ];

    expect(treeOf(fields, { seo: { title: "Page" }, legal: { notice: "" } })).toStrictEqual([
      {
        kind: "group",
        label: "Seo",
        address: "seo",
        children: [{ kind: "leaf", label: "Title", address: "seo.title", required: false }],
      },
    ]);
  });

  it("numbers the elements of an array under the element's singular", () => {
    const fields: ConfiguredField[] = [
      {
        name: "features",
        type: "array",
        labels: { singular: "Feature" },
        fields: [text("title")],
      },
    ];
    const document = {
      features: [
        { id: "f1", title: "One" },
        { id: "f2", title: "Two" },
      ],
    };

    expect(treeOf(fields, document)).toStrictEqual([
      {
        kind: "group",
        label: "Features",
        address: "features",
        children: [
          {
            kind: "group",
            label: "Feature 1",
            address: "features.f1",
            children: [
              { kind: "leaf", label: "Title", address: "features.f1.title", required: false },
            ],
          },
          {
            kind: "group",
            label: "Feature 2",
            address: "features.f2",
            children: [
              { kind: "leaf", label: "Title", address: "features.f2.title", required: false },
            ],
          },
        ],
      },
    ]);
  });

  it("labels a block element by its block, numbered within the list", () => {
    const fields: ConfiguredField[] = [
      {
        name: "sections",
        type: "blocks",
        blocks: [
          { slug: "hero", fields: [text("heading")] },
          { slug: "text", fields: [text("body")] },
        ],
      },
    ];
    const document = {
      sections: [
        { id: "b1", blockType: "hero", heading: "Big" },
        { id: "b2", blockType: "text", body: "Words" },
      ],
    };

    expect(treeOf(fields, document)).toStrictEqual([
      {
        kind: "group",
        label: "Sections",
        address: "sections",
        children: [
          {
            kind: "group",
            label: "Hero 1",
            address: "sections.b1:hero",
            children: [
              {
                kind: "leaf",
                label: "Heading",
                address: "sections.b1:hero.heading",
                required: false,
              },
            ],
          },
          {
            kind: "group",
            label: "Text 2",
            address: "sections.b2:text",
            children: [
              { kind: "leaf", label: "Body", address: "sections.b2:text.body", required: false },
            ],
          },
        ],
      },
    ]);
  });

  describe("a list whose rows are the locale's own", () => {
    const note = { slug: "note", fields: [text("text"), text("footnote")] };

    it("comes as own-rows holding its rows field by field, when the list is localized itself", () => {
      const fields: ConfiguredField[] = [
        { name: "sidebar", type: "blocks", localized: true, blocks: [note] },
      ];
      const document = {
        sidebar: [
          { id: "s1", blockType: "note", text: "One", footnote: "a" },
          { id: "s2", blockType: "note", text: "Two", footnote: "" },
        ],
      };

      expect(treeOf(fields, document)).toStrictEqual([
        {
          kind: "own-rows",
          label: "Sidebar",
          address: "sidebar",
          children: [
            {
              kind: "group",
              label: "Note 1",
              address: "sidebar.s1:note",
              children: [
                leaf("sidebar.s1:note.text", "Text"),
                leaf("sidebar.s1:note.footnote", "Footnote"),
              ],
            },
            {
              kind: "group",
              label: "Note 2",
              address: "sidebar.s2:note",
              children: [leaf("sidebar.s2:note.text", "Text")],
            },
          ],
        },
      ]);
    });

    it("comes as own-rows when a localized group above makes it per-locale", () => {
      const fields: ConfiguredField[] = [
        {
          name: "box",
          type: "group",
          localized: true,
          fields: [{ name: "cards", type: "array", fields: [text("label")] }],
        },
      ];

      expect(treeOf(fields, { box: { cards: [{ id: "c1", label: "One" }] } })).toStrictEqual([
        {
          kind: "group",
          label: "Box",
          address: "box",
          children: [
            {
              kind: "own-rows",
              label: "Cards",
              address: "box.cards",
              children: [
                {
                  kind: "group",
                  label: "Cards 1",
                  address: "box.cards.c1",
                  children: [leaf("box.cards.c1.label", "Label")],
                },
              ],
            },
          ],
        },
      ]);
    });

    it("marks only the outermost such list: a list inside one of its rows is a plain group", () => {
      const fields: ConfiguredField[] = [
        {
          name: "items",
          type: "array",
          localized: true,
          fields: [{ name: "subs", type: "array", fields: [text("text")] }],
        },
      ];
      const tree = treeOf(fields, { items: [{ id: "i1", subs: [{ id: "u1", text: "Sub" }] }] });

      const row = tree[0]?.kind === "own-rows" ? tree[0].children[0] : undefined;
      const subs = row?.kind === "group" ? row.children[0] : undefined;
      expect(tree[0]?.kind).toBe("own-rows");
      expect(subs?.kind).toBe("group");
    });

    it("leaves a shared list, one row for every locale, a plain group", () => {
      const fields: ConfiguredField[] = [{ name: "cards", type: "array", fields: [text("label")] }];

      expect(treeOf(fields, { cards: [{ id: "c1", label: "One" }] })[0]?.kind).toBe("group");
    });
  });

  it("answers nothing for a document with no translatable text", () => {
    expect(treeOf([text("title")], { title: "" })).toStrictEqual([]);
  });
});
