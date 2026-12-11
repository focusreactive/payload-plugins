import { describe, expect, it } from "vitest";
import type { Field } from "payload";

import { DataReconciler } from "../DataReconciler.js";
import type { ReconcileRun } from "../DataReconciler.types.js";

const LINK = "translatorKitSource";

const schema: Field[] = [
  {
    name: "sections",
    type: "blocks",
    localized: true,
    blocks: [
      {
        slug: "hero",
        fields: [
          { name: "heading", type: "text", localized: true },
          {
            name: "points",
            type: "array",
            fields: [{ name: "text", type: "text", localized: true }],
          },
        ],
      },
      { slug: "cta", fields: [{ name: "caption", type: "text", localized: true }] },
    ],
  },
];

const update = (selection: readonly string[]): ReconcileRun => {
  return {
    selection,
    mode: "update",
    unlinkedLists: "skip",
    answers: {},
  };
};

const reconcile = (source: unknown, target: unknown, run: ReconcileRun) => {
  return new DataReconciler(schema).reconcileRun({ sections: source }, { sections: target }, run);
};

const texts = (rows: unknown) => {
  return (rows as Record<string, unknown>[]).map((row) => row.heading ?? row.caption);
};

describe("DataReconciler — an update run", () => {
  const source = [
    { id: "a1", blockType: "hero", heading: "Alpha" },
    { id: "a2", blockType: "hero", heading: "Bravo-3" },
    { id: "a3", blockType: "cta", caption: "Charlie" },
  ];
  const target = [
    { id: "x7", blockType: "hero", heading: "MANUAL", [LINK]: "a1" },
    { id: "x8", blockType: "cta", caption: "DE only" },
    { id: "x9", blockType: "hero", heading: "de:Bravo-2", [LINK]: "a2" },
  ];
  const run = update(["sections.a2:hero.heading", "sections.a3:cta.caption"]);

  it("keeps the target's rows, order and ids, and inserts the touched source row with no pair", () => {
    const { data } = reconcile(source, target, run);

    expect(data.sections).toEqual([
      { id: "x7", blockType: "hero", heading: "MANUAL", [LINK]: "a1" },
      { id: "x8", blockType: "cta", caption: "DE only" },
      { id: "x9", blockType: "hero", heading: "de:Bravo-2", [LINK]: "a2" },
      { blockType: "cta", caption: "Charlie", [LINK]: "a3" },
    ]);
  });

  it("aligns the source with what it writes: the paired row's source, nothing for the row left alone", () => {
    const { origin } = reconcile(source, target, run);

    expect(origin.sections).toEqual([source[0], null, source[1], source[2]]);
  });

  it("reports the inserted row, so its every leaf is translated", () => {
    expect(reconcile(source, target, run).insertedRows).toEqual(["sections.a3:cta"]);
  });

  it("does not insert a source row with no pair that the run does not touch", () => {
    const { data } = reconcile(source, target, update(["sections.a2:hero.heading"]));

    expect(texts(data.sections)).toEqual(["MANUAL", "DE only", "de:Bravo-2"]);
  });

  it("inserts a row whose nested leaf alone is touched, whole", () => {
    const nested = [
      { id: "a1", blockType: "hero", heading: "Alpha", points: [{ id: "p1", text: "One" }] },
    ];

    const { data, insertedRows } = reconcile(
      nested,
      [],
      update(["sections.a1:hero.points.p1.text"])
    );

    expect(data.sections).toEqual([
      {
        blockType: "hero",
        heading: "Alpha",
        points: [{ text: "One", [LINK]: "p1" }],
        [LINK]: "a1",
      },
    ]);
    expect(insertedRows).toEqual(["sections.a1:hero"]);
  });
});

describe("DataReconciler — where an inserted row goes", () => {
  const source = ["S", "A", "M", "B", "E"].map((name) => ({
    id: name,
    blockType: "cta",
    caption: name,
  }));
  const target = [
    { id: "xa", blockType: "cta", caption: "de:A", [LINK]: "A" },
    { id: "xb", blockType: "cta", caption: "de:B", [LINK]: "B" },
  ];
  const all = update(source.map((row) => `sections.${row.id}:cta.caption`));

  it("after its preceding sibling's pair; before the following pair at the start; after the last pair at the end", () => {
    const { data } = reconcile(source, target, all);

    expect(texts(data.sections)).toEqual(["S", "de:A", "M", "de:B", "E"]);
  });

  it("at the end of an empty target, in source order", () => {
    const { data } = reconcile(source, [], all);

    expect(texts(data.sections)).toEqual(["S", "A", "M", "B", "E"]);
  });

  it("keeps the source order of two rows anchored to the same pair", () => {
    const two = [
      source[1],
      { id: "N1", blockType: "cta", caption: "N1" },
      { id: "N2", blockType: "cta", caption: "N2" },
    ];
    const { data } = reconcile(
      two,
      [target[0]],
      update(["sections.N1:cta.caption", "sections.N2:cta.caption"])
    );

    expect(texts(data.sections)).toEqual(["de:A", "N1", "N2"]);
  });
});

describe("DataReconciler — rows the pairing leaves alone", () => {
  const source = [{ id: "a1", blockType: "hero", heading: "Alpha-2" }];
  const run = update(["sections.a1:hero.heading"]);

  it("a copy carrying a claimed link is written as it is, and has no source", () => {
    const target = [
      { id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" },
      { id: "x2", blockType: "hero", heading: "COPY", [LINK]: "a1" },
    ];

    const { data, origin } = reconcile(source, target, run);

    expect(data.sections).toEqual(target);
    expect(origin.sections).toEqual([source[0], null]);
  });

  it("a row whose source row is gone is written as it is", () => {
    const target = [
      { id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" },
      { id: "x2", blockType: "cta", caption: "de:Charlie", [LINK]: "deleted" },
    ];

    expect(reconcile(source, target, run).data.sections).toEqual(target);
  });
});

describe("DataReconciler — a list with rows and no links", () => {
  const source = [{ id: "a1", blockType: "hero", heading: "Alpha" }];
  const target = [{ id: "x1", blockType: "hero", heading: "Eigener Held" }];
  const touched = ["sections.a1:hero.heading"];

  it("is written as it is when the answer is skip, and reported", () => {
    const result = reconcile(source, target, update(touched));

    expect(result.data.sections).toEqual(target);
    expect(result.unlinkedLists).toEqual([{ address: "sections", sourceRows: 1, targetRows: 1 }]);
  });

  it("counts the source rows a run could add, not one of a block type the schema lost", () => {
    const withUnknown = [...source, { id: "a9", blockType: "gone", heading: "Old" }];
    const two = [...target, { id: "x2", blockType: "cta", caption: "Eigene" }];

    expect(reconcile(withUnknown, two, update(touched)).unlinkedLists).toEqual([
      { address: "sections", sourceRows: 1, targetRows: 2 },
    ]);
  });

  it("gets the source rows beside its own when the answer is append", () => {
    const result = reconcile(source, target, { ...update(touched), unlinkedLists: "append" });

    expect(texts(result.data.sections)).toEqual(["Eigener Held", "Alpha"]);
  });

  it("is not reported when the run does not touch it", () => {
    expect(reconcile(source, target, update([])).unlinkedLists).toEqual([]);
  });

  it("is not a question when the target list is empty", () => {
    expect(reconcile(source, [], update(touched)).unlinkedLists).toEqual([]);
  });

  it("is replaced by the source's rows, linked, when its own answer is replace, and not reported", () => {
    const result = reconcile(source, target, {
      ...update(touched),
      answers: { sections: "replace" },
    });

    expect(result.data.sections).toEqual([{ blockType: "hero", heading: "Alpha", [LINK]: "a1" }]);
    expect(result.replacedLists).toEqual(["sections"]);
    expect(result.unlinkedLists).toEqual([]);
  });

  it("gets the source rows beside its own when its own answer is append, whatever the run's", () => {
    const result = reconcile(source, target, {
      ...update(touched),
      answers: { sections: "append" },
    });

    expect(texts(result.data.sections)).toEqual(["Eigener Held", "Alpha"]);
    expect(result.unlinkedLists).toEqual([]);
  });

  it("is replaced by the source's rows when the run's answer is replace, and not reported", () => {
    const result = reconcile(source, target, { ...update(touched), unlinkedLists: "replace" });

    expect(result.data.sections).toEqual([{ blockType: "hero", heading: "Alpha", [LINK]: "a1" }]);
    expect(result.replacedLists).toEqual(["sections"]);
    expect(result.unlinkedLists).toEqual([]);
  });

  it("replaces a list the run's selection does not touch, when the run's answer is replace", () => {
    const result = reconcile(source, target, { ...update([]), unlinkedLists: "replace" });

    expect(result.replacedLists).toEqual(["sections"]);
  });

  it("keeps a list that has links as it is when the run's answer is replace", () => {
    const linked = [{ id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" }];
    const result = reconcile(source, linked, { ...update(touched), unlinkedLists: "replace" });

    expect(result.data.sections).toEqual(linked);
    expect(result.replacedLists).toEqual([]);
  });

  it("lets a list's own append win over the run's replace", () => {
    const result = reconcile(source, target, {
      ...update(touched),
      unlinkedLists: "replace",
      answers: { sections: "append" },
    });

    expect(texts(result.data.sections)).toEqual(["Eigener Held", "Alpha"]);
    expect(result.replacedLists).toEqual([]);
  });

  it("ignores an answer given for a list that has links", () => {
    const linked = [{ id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" }];
    const result = reconcile(source, linked, {
      ...update(touched),
      answers: { sections: "replace" },
    });

    expect(result.data.sections).toEqual(linked);
    expect(result.replacedLists).toEqual([]);
  });

  it("is not a question when the source has no row a run could add", () => {
    const unknownOnly = [{ id: "a9", blockType: "gone", heading: "Old" }];

    expect(reconcile([], target, { ...update([]), selection: "all" }).unlinkedLists).toEqual([]);
    expect(
      reconcile(unknownOnly, target, { ...update([]), selection: "all" }).unlinkedLists
    ).toEqual([]);
  });
});

describe("DataReconciler — rebuild", () => {
  it("takes the source's rows and order, keeps paired ids, removes rows without a pair, links every row", () => {
    const source = [
      { id: "a1", blockType: "hero", heading: "Alpha" },
      { id: "a2", blockType: "cta", caption: "Charlie" },
    ];
    const target = [
      { id: "x2", blockType: "cta", caption: "MANUAL", [LINK]: "a2" },
      { id: "x3", blockType: "cta", caption: "DE only" },
      { id: "x4", blockType: "cta", caption: "COPY", [LINK]: "a2" },
      { id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" },
    ];

    const { data, origin } = reconcile(source, target, { ...update([]), mode: "rebuild" });

    expect((data.sections as Record<string, unknown>[]).map((row) => [row.id, row[LINK]])).toEqual([
      ["x1", "a1"],
      ["x2", "a2"],
    ]);
    expect(origin.sections).toEqual(source);
  });
});

describe("DataReconciler — a source row of a block type the config no longer has", () => {
  const source = [
    { id: "a1", blockType: "hero", heading: "Alpha" },
    { id: "a9", blockType: "gone", body: "Old English" },
  ];

  it("is not written by a rebuild: no source text reaches the target", () => {
    const { data } = reconcile(source, [], { ...update([]), mode: "rebuild" });

    expect(data.sections).toEqual([{ blockType: "hero", heading: "Alpha", [LINK]: "a1" }]);
  });

  it("is not written by a list's replace answer either", () => {
    const target = [{ id: "x1", blockType: "hero", heading: "Eigener" }];
    const { data } = reconcile(source, target, {
      ...update([]),
      answers: { sections: "replace" },
    });

    expect(data.sections).toEqual([{ blockType: "hero", heading: "Alpha", [LINK]: "a1" }]);
  });
});

describe("DataReconciler — shared rows keep their shape", () => {
  const shared: Field[] = [
    { name: "items", type: "array", fields: [{ name: "label", type: "text", localized: true }] },
  ];

  it("follows the source's order, pairs by id, and writes no link", () => {
    const result = new DataReconciler(shared).reconcileRun(
      {
        items: [
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ],
      },
      { items: [{ id: "b", label: "de:B" }] },
      update([])
    );

    expect(result.data.items).toEqual([
      { id: "a", label: "A" },
      { id: "b", label: "de:B" },
    ]);
    expect(result.insertedRows).toEqual([]);
  });
});
