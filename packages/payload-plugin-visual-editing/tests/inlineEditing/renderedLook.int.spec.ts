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

const articleWith = (html: string) => {
  const rendered = document.createElement("div");
  rendered.innerHTML = html;
  document.body.append(rendered);
  return rendered;
};

describe("the look of links the site renders", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("takes the class of a link of the text, not of a permalink of a heading before it", () => {
    const rendered = articleWith(`
      <h2 id="intro">Intro <a class="hash-link" href="#intro" aria-hidden="true">#</a></h2>
      <p>Read <a class="text-link" href="/docs">the docs</a> first.</p>
    `);

    expect(lookOf(rendered, NO_STATE).theme.link).toBe("text-link");
  });

  it("takes the class of no link the site hides", () => {
    const rendered = articleWith(`
      <p><a class="ghost" href="/hidden" style="opacity: 0">hidden</a></p>
      <p><a class="skip" href="/none" style="display: none">none</a></p>
      <p><a class="empty" href="/empty"></a></p>
    `);

    expect(lookOf(rendered, NO_STATE).theme.link).toBeUndefined();
  });

  it("takes the class of the first link of the text when there is no other kind", () => {
    const rendered = articleWith(
      `<p><a class="text-link" href="/a">A</a> and <a class="other" href="/b">B</a></p>`
    );

    expect(lookOf(rendered, NO_STATE).theme.link).toBe("text-link");
  });
});
