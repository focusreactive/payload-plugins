import { describe, expect, it } from "vitest";

import type { ComponentSlot } from "../ComponentContext.interface.js";
import { RIGHT, bootComponents, component, editSlot, listSlot } from "./componentFixtures.js";

const slot = (extra: Partial<ComponentSlot> = {}): ComponentSlot => ({
  slot: "beforeListTable",
  component: { path: "/components/ExportButton" },
  right: RIGHT,
  ...extra,
});

const entriesFor = async (...slots: ComponentSlot[]): Promise<number> => {
  const { posts } = await bootComponents(slots.map((one) => component((ctx) => ctx.addSlot(one))));
  return listSlot(posts).length;
};

describe("which slot specs are one entry", () => {
  it("collapses an identical spec", async () => {
    expect(await entriesFor(slot(), slot())).toBe(1);
  });

  it("keeps a differing right as its own entry, each with its own gate", async () => {
    const { posts } = await bootComponents([
      component((ctx) => ctx.addSlot(slot())),
      component((ctx) =>
        ctx.addSlot(
          slot({ right: { module: "translator:document-translation", right: "publish" } })
        )
      ),
    ]);

    const gates = listSlot(posts).map((entry) => entry.serverProps.gate);
    expect(gates).toHaveLength(2);
    expect(gates[0]).not.toBe(gates[1]);
  });

  it("keeps differing props as two entries", async () => {
    expect(
      await entriesFor(slot({ props: () => ({ a: 1 }) }), slot({ props: () => ({ a: 2 }) }))
    ).toBe(2);
  });

  it("treats { a, b } and { b, a } as one", async () => {
    expect(
      await entriesFor(
        slot({ props: () => ({ a: 1, b: 2 }) }),
        slot({ props: () => ({ b: 2, a: 1 }) })
      )
    ).toBe(1);
  });

  it.each([
    ["NaN and null", { limit: Number.NaN }, { limit: null }],
    ["Infinity and null", { limit: Infinity }, { limit: null }],
    ["Infinity and -Infinity", { limit: Infinity }, { limit: -Infinity }],
    ["-0 and 0", { limit: -0 }, { limit: 0 }],
    ["a one-hole array and an empty one", { ids: new Array(1) }, { ids: [] }],
    ["[undefined] and [null]", { limit: [undefined] }, { limit: [null] }],
    ["undefined and null", { limit: undefined }, { limit: null }],
    ["the string 1 and the number 1", { limit: "1" }, { limit: 1 }],
  ])("keeps %s apart", async (_name, first, second) => {
    expect(await entriesFor(slot({ props: () => first }), slot({ props: () => second }))).toBe(2);
  });

  it("keeps one path with two export names as two", async () => {
    expect(
      await entriesFor(
        slot({ component: { path: "/c/X", exportName: "A" } }),
        slot({ component: { path: "/c/X", exportName: "B" } })
      )
    ).toBe(2);
  });

  it("reads a missing export name as default", async () => {
    expect(
      await entriesFor(
        slot({ component: { path: "/c/X" } }),
        slot({ component: { path: "/c/X", exportName: "default" } })
      )
    ).toBe(1);
  });

  it("does not collapse the same spec on different slots", async () => {
    const { posts } = await bootComponents([
      component((ctx) => ctx.addSlot(slot())),
      component((ctx) => ctx.addSlot(slot({ slot: "beforeDocumentControls" }))),
    ]);

    expect(listSlot(posts)).toHaveLength(1);
    expect(editSlot(posts)).toHaveLength(1);
  });
});
