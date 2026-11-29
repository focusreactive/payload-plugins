import { afterEach, describe, expect, it } from "vitest";

import type { VeEditorState } from "../../src/shared/protocol";

import { lookOf } from "../../src/client/inlineEditing/richText/renderedLook";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

const NO_STATE = { root: { children: [] } } as unknown as VeEditorState;

const icon = (name: string) => {
  const drawn = document.createElementNS(SVG_NAMESPACE, "svg");
  drawn.setAttribute("aria-hidden", "true");
  drawn.setAttribute("data-icon", name);
  return drawn;
};

const listOf = (icons: readonly string[]) => {
  const rendered = document.createElement("div");
  const list = document.createElement("ul");
  list.append(
    ...icons.map((name, position) => {
      const item = document.createElement("li");
      item.append(icon(name), `Item ${position + 1}`);
      return item;
    })
  );
  rendered.append(list);
  document.body.append(rendered);
  return rendered;
};

const iconsOfTheRules = (style: string | undefined) =>
  [
    ...(style ?? "").matchAll(/(?:nth-child\(([^)]*)\))?::before\{[^}]*data-icon%3D%22(\w+)%22/gu),
  ].map(([, position, name]) => [position ?? "every", name]);

describe("the look of the list icons the site renders", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("draws one icon for every item of a list whose items all show it", () => {
    const { style } = lookOf(listOf(["check", "check", "check"]), NO_STATE);

    expect(iconsOfTheRules(style)).toEqual([["every", "check"]]);
  });

  it("draws the icon of each place of a list whose icons take turns, also for items added later", () => {
    const { style } = lookOf(
      listOf(["house", "asterisk", "link", "check", "house", "asterisk"]),
      NO_STATE
    );

    expect(iconsOfTheRules(style)).toEqual([
      ["4n + 1", "house"],
      ["4n + 2", "asterisk"],
      ["4n + 3", "link"],
      ["4n + 4", "check"],
    ]);
  });

  it("draws the icon of each item of a list whose icons never repeat", () => {
    const { style } = lookOf(listOf(["house", "asterisk"]), NO_STATE);

    expect(iconsOfTheRules(style)).toEqual([
      ["2n + 1", "house"],
      ["2n + 2", "asterisk"],
    ]);
  });
});
