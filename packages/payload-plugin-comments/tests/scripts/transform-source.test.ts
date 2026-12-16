import { describe, expect, it } from "vitest";
import { transformSource } from "../../scripts/prefix-classes";

const t = (code: string) => transformSource(code, "dist/fake.js").code;

describe("transformSource", () => {
  it("transforms className string props in jsx calls", () => {
    expect(t(`jsx("div", { className: "flex gap-2" });`)).toBe(
      `jsx("div", { className: "frcomments:flex frcomments:gap-2" });`
    );
  });

  it("keeps frcomments- component classes in className", () => {
    expect(t(`jsx("div", { className: "frcomments-drawer relative" });`)).toBe(
      `jsx("div", { className: "frcomments-drawer frcomments:relative" });`
    );
  });

  it("transforms ternary branches in className but not conditions", () => {
    expect(t(`jsx("div", { className: mode === "desktop" ? "flex" : "hidden" });`)).toBe(
      `jsx("div", { className: mode === "desktop" ? "frcomments:flex" : "frcomments:hidden" });`
    );
  });

  it("transforms cn() args: literals, ternaries, && right side only", () => {
    expect(t(`cn("mt-[8px] flex-col", open ? "flex" : "hidden");`)).toBe(
      `cn("frcomments:mt-[8px] frcomments:flex-col", open ? "frcomments:flex" : "frcomments:hidden");`
    );
    expect(t(`cn(status === "resolved" && "bg-neutral-100");`)).toBe(
      `cn(status === "resolved" && "frcomments:bg-neutral-100");`
    );
  });

  it("does not descend into non-cn calls inside cn args", () => {
    expect(t(`cn(statusVar({ status: "good" }), "flex");`)).toBe(
      `cn(statusVar({ status: "good" }), "frcomments:flex");`
    );
  });

  it("transforms cva base and variant values but not variant keys or defaultVariants", () => {
    const input = `const v = cva("rounded-full grid", {
  variants: { size: { medium: "w-4 h-4", large: "w-8" } },
  defaultVariants: { size: "medium" },
});`;
    const output = `const v = cva("frcomments:rounded-full frcomments:grid", {
  variants: { size: { medium: "frcomments:w-4 frcomments:h-4", large: "frcomments:w-8" } },
  defaultVariants: { size: "medium" },
});`;
    expect(t(input)).toBe(output);
  });

  it("transforms only class/className values in compoundVariants", () => {
    const input = `cva("base-x", { variants: { a: { on: "p-1" } }, compoundVariants: [{ a: "on", class: "m-2" }] });`;
    const output = `cva("frcomments:base-x", { variants: { a: { on: "frcomments:p-1" } }, compoundVariants: [{ a: "on", class: "frcomments:m-2" }] });`;
    expect(t(input)).toBe(output);
  });

  it("transforms string keys in clsx object syntax, not values", () => {
    expect(t(`cn({ "flex gap-2": isOpen });`)).toBe(
      `cn({ "frcomments:flex frcomments:gap-2": isOpen });`
    );
  });

  it("prefixes multiline no-substitution template literals, preserving whitespace", () => {
    const input = 'jsx("textarea", { className: `\n  w-full resize-none\n  text-[13px]\n` });';
    const output =
      'jsx("textarea", { className: "\\n  frcomments:w-full frcomments:resize-none\\n  frcomments:text-[13px]\\n" });';
    expect(t(input)).toBe(output);
  });

  it("leaves unrelated strings untouched", () => {
    const input = `const PKG = "@focus-reactive/payload-plugin-comments"; jsx("div", { "aria-label": "flex layout" });`;
    expect(t(input)).toBe(input);
  });

  it("is idempotent", () => {
    const once = t(`jsx("div", { className: "flex frcomments-drawer" });`);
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
  const t0 = props.pending ? "frcomments:truncate frcomments:pointer-events-none" : void 0;
  let t1;
  if ($[0] !== t0) {
    t1 = cn("frcomments:flex", t0);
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
    expect(t(input)).toContain(`t0 = "frcomments:grid frcomments:items-center";`);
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
    expect(output).toContain(`const t0 = "frcomments:flex";`);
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
    expect(t(input)).toContain(`const t0 = "frcomments:flex";`);
  });

  it("throws with file:line:col on template literals with substitutions", () => {
    const substitution = "$".concat("{extra}");
    expect(() => t(`jsx("div", { className: \`flex ${substitution}\` });`)).toThrow(
      /dist\/fake\.js:1:\d+/u
    );
  });
});
