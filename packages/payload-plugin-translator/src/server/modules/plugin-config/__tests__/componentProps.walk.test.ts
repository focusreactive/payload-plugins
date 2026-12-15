import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { RIGHT, bootComponents, component } from "./componentFixtures.js";

class Bar {
  value = 1;
}

const withProps = (props: unknown) =>
  bootComponents([
    component((ctx) =>
      ctx.addSlot({
        slot: "beforeListTable",
        component: { path: "/components/ExportButton" },
        right: RIGHT,
        props: () => props as never,
      })
    ),
  ]);

const cycle = (): Record<string, unknown> => {
  const looped: Record<string, unknown> = {};
  looped.self = looped;
  return looped;
};

describe("a JavaScript host's props are walked at startup", () => {
  it.each([
    ["a function", { onExport: () => 1 }, "props.onExport"],
    ["a data-only class instance", { b: new Bar() }, "props.b"],
    ["Object.create(null)", { b: Object.create(null) }, "props.b"],
    ["a Date", { when: new Date() }, "props.when"],
    ["a Map", { m: new Map() }, "props.m"],
    ["a cycle", { loop: cycle() }, "props.loop.self"],
    ["a symbol", { s: Symbol("x") }, "props.s"],
    ["a bigint", { big: 10n }, "props.big"],
    ["an array holding a class instance", { list: [1, new Bar()] }, "props.list[1]"],
  ])("refuses %s, naming the target, the slot and the key", async (_name, props, key) => {
    const attempt = withProps(props);

    await expect(attempt).rejects.toThrow(TranslatorConfigError);
    await expect(attempt).rejects.toThrow("/components/ExportButton");
    await expect(attempt).rejects.toThrow("beforeListTable");
    await expect(attempt).rejects.toThrow(key);
  });

  it("boots one object reached by two keys", async () => {
    const shared = { limit: 5 };

    await expect(withProps({ primary: shared, fallback: shared })).resolves.toBeDefined();
  });

  it("boots plain data of every allowed kind", async () => {
    await expect(
      withProps({ a: "s", b: 1, c: true, d: null, e: undefined, f: [1, { g: [] }], h: Number.NaN })
    ).resolves.toBeDefined();
  });

  it("reaches the walk's error for a bigint, never JSON.stringify's", async () => {
    await expect(withProps({ big: 10n })).rejects.not.toThrow(/serialize/u);
  });
});
