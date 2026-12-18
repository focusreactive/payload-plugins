import { describe, expect, it } from "vitest";
import { transformSource } from "../../scripts/prefix-classes";

const t = (code: string) => transformSource(code, "dist/fake.js").code;

describe("transformSource", () => {
  it("transforms className string props in jsx calls", () => {
    expect(t(`jsx("div", { className: "flex gap-2" });`)).toBe(
      `jsx("div", { className: "franalytics:flex franalytics:gap-2" });`
    );
  });

  it("keeps franalytics- component classes in className", () => {
    expect(t(`jsx("div", { className: "franalytics-view relative" });`)).toBe(
      `jsx("div", { className: "franalytics-view franalytics:relative" });`
    );
  });

  it("transforms ternary branches in className but not conditions", () => {
    expect(t(`jsx("div", { className: mode === "desktop" ? "flex" : "hidden" });`)).toBe(
      `jsx("div", { className: mode === "desktop" ? "franalytics:flex" : "franalytics:hidden" });`
    );
  });

  it("transforms cn() args: literals, ternaries, && right side only", () => {
    expect(t(`cn("mt-[8px] flex-col", open ? "flex" : "hidden");`)).toBe(
      `cn("franalytics:mt-[8px] franalytics:flex-col", open ? "franalytics:flex" : "franalytics:hidden");`
    );
    expect(t(`cn(tone === "positive" && "bg-(--franalytics-metric-pos-bg)");`)).toBe(
      `cn(tone === "positive" && "franalytics:bg-(--franalytics-metric-pos-bg)");`
    );
  });

  it("does not descend into non-cn calls inside cn args", () => {
    expect(t(`cn(toneVar({ tone: "positive" }), "flex");`)).toBe(
      `cn(toneVar({ tone: "positive" }), "franalytics:flex");`
    );
  });

  it("transforms cva base and variant values but not variant keys or defaultVariants", () => {
    const input = `const v = cva("rounded-full grid", {
  variants: { size: { medium: "w-4 h-4", large: "w-8" } },
  defaultVariants: { size: "medium" },
});`;
    const output = `const v = cva("franalytics:rounded-full franalytics:grid", {
  variants: { size: { medium: "franalytics:w-4 franalytics:h-4", large: "franalytics:w-8" } },
  defaultVariants: { size: "medium" },
});`;
    expect(t(input)).toBe(output);
  });

  it("transforms only class/className values in compoundVariants", () => {
    const input = `cva("base-x", { variants: { a: { on: "p-1" } }, compoundVariants: [{ a: "on", class: "m-2" }] });`;
    const output = `cva("franalytics:base-x", { variants: { a: { on: "franalytics:p-1" } }, compoundVariants: [{ a: "on", class: "franalytics:m-2" }] });`;
    expect(t(input)).toBe(output);
  });

  it("transforms string keys in clsx object syntax, not values", () => {
    expect(t(`cn({ "flex gap-2": isOpen });`)).toBe(
      `cn({ "franalytics:flex franalytics:gap-2": isOpen });`
    );
  });

  it("leaves unrelated strings untouched", () => {
    const input = `const PKG = "@focus-reactive/payload-plugin-analytics"; jsx("div", { "aria-label": "flex layout" });`;
    expect(t(input)).toBe(input);
  });

  it("is idempotent", () => {
    const once = t(`jsx("div", { className: "flex franalytics-view" });`);
    expect(t(once)).toBe(once);
  });

  it("reports changed=false for untouched files", () => {
    expect(transformSource(`const x = 1;`, "dist/x.js").changed).toBe(false);
  });

  it("follows a variable in a class position to the literals assigned to it", () => {
    const input = `function Card(props) {
  const t0 = props.pending ? "truncate pointer-events-none" : void 0;
  let t1;
  if ($[0] !== t0) {
    t1 = cn("flex", t0);
    $[0] = t0;
    $[1] = t1;
  } else {
    t1 = $[1];
  }
  return jsx("div", { className: t1 });
}`;
    const output = `function Card(props) {
  const t0 = props.pending ? "franalytics:truncate franalytics:pointer-events-none" : void 0;
  let t1;
  if ($[0] !== t0) {
    t1 = cn("franalytics:flex", t0);
    $[0] = t0;
    $[1] = t1;
  } else {
    t1 = $[1];
  }
  return jsx("div", { className: t1 });
}`;
    expect(t(input)).toBe(output);
  });

  it("follows a variable from a nested function to the enclosing one", () => {
    const input = `function List(props) {
  let t0;
  t0 = "grid items-center";
  return props.rows.map((row) => jsx("div", { className: t0 }, row.id));
}`;
    expect(t(input)).toContain(`t0 = "franalytics:grid franalytics:items-center";`);
  });

  it("does not follow a variable into another function with the same name", () => {
    const input = `function First() {
  const t0 = "flex";
  return jsx("div", { className: t0 });
}
function Second() {
  const t0 = "plain label";
  return jsx("div", { title: t0 });
}`;
    const output = t(input);
    expect(output).toContain(`const t0 = "franalytics:flex";`);
    expect(output).toContain(`const t0 = "plain label";`);
  });

  it("does not follow a parameter that shadows an outer variable", () => {
    const input = `const className = "outer value";
function Tile({ className }) {
  return jsx("div", { className: className });
}`;
    expect(t(input)).toBe(input);
  });

  it("prefixes a literal once when two class positions read the same variable", () => {
    const input = `function Pair() {
  const t0 = "flex";
  return jsxs("div", { className: t0, children: jsx("span", { className: t0 }) });
}`;
    expect(t(input)).toContain(`const t0 = "franalytics:flex";`);
  });

  it("throws with file:line:col on template literals with substitutions", () => {
    const substitution = "$".concat("{extra}");
    expect(() => t(`jsx("div", { className: \`flex ${substitution}\` });`)).toThrow(
      /dist\/fake\.js:1:\d+/u
    );
  });
});
