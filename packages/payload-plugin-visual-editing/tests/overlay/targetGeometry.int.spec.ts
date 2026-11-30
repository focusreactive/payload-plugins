import { beforeEach, describe, expect, it, vi } from "vitest";

import { DATA_VE_TARGET_ATTR } from "../../src/client/overlay/constants";
import {
  areaOf,
  DATA_VE_COVER_ATTR,
  measureTargets,
  rectOf,
  targetWithArea,
} from "../../src/client/overlay/targetGeometry";
import { findTargetAncestor } from "../../src/client/overlay/targetSelector";

import { measuredPage } from "../support/measuredPage";

const isShown = () => true;

describe("the area of an edit target", () => {
  let main: HTMLElement;

  const targetIn = (markup: string): HTMLElement => {
    main.innerHTML = markup;
    const target = main.querySelector<HTMLElement>("[data-field]") as HTMLElement;
    target.setAttribute(DATA_VE_TARGET_ATTR, "title");
    return target;
  };

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
  });

  it("is the block around a line of text that is all the block holds", () => {
    const target = targetIn(`<h1> <span data-field style="display:inline">Title</span> </h1>`);

    expect(areaOf(target)).toBe(main.querySelector("h1"));
  });

  it("is the target itself when the target is a block", () => {
    const target = targetIn(`<section><p data-field>Text</p></section>`);

    expect(areaOf(target)).toBe(target);
  });

  it("is the target itself when its parent holds anything else", () => {
    const target = targetIn(`<p><span data-field style="display:inline">Label</span> and more</p>`);

    expect(areaOf(target)).toBe(target);
  });

  it("never grows into another edit target", () => {
    const target = targetIn(
      `<a ${DATA_VE_TARGET_ATTR}="link"><span data-field style="display:inline">Label</span></a>`
    );

    expect(areaOf(target)).toBe(target);
  });

  it("gives a press anywhere in the block to the line of text it holds", () => {
    const target = targetIn(
      `<div><h1><span data-field style="display:inline">Title</span></h1></div>`
    );
    const heading = main.querySelector("h1") as HTMLElement;

    expect(targetWithArea(heading)).toBe(target);
    expect(findTargetAncestor(heading, isShown)).toBe(target);
    expect(findTargetAncestor(main.querySelector("div"), isShown)).toBeNull();
  });
});

const boxOf = ({ height, left, top, width }: DOMRect) => [left, top, width, height];

const textOf = (element: Element) => element.firstChild as Text;

describe("the rect of an edit target", () => {
  let main: HTMLElement;
  let title: HTMLElement;
  const titleBox = new DOMRect(0, 0, 200, 20);

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    title = document.createElement("h3");
    title.setAttribute(DATA_VE_TARGET_ATTR, "title");
    title.textContent = "A title longer than its card";
    main.append(title);
    document.body.append(main);
  });

  it("holds the letters of a text drawn past its box", () => {
    const page = measuredPage({
      boxes: [[title, titleBox]],
      texts: [[textOf(title), [new DOMRect(0, -5, 180, 30)]]],
    });

    expect(boxOf(rectOf(title, page))).toEqual([0, -5, 200, 30]);
  });

  it("leaves out the text that the target cuts off with an ellipsis", () => {
    const page = measuredPage({
      boxes: [[title, titleBox]],
      styles: [[title, { overflowX: "hidden" }]],
      texts: [[textOf(title), [new DOMRect(0, 0, 600, 20)]]],
    });

    expect(boxOf(rectOf(title, page))).toEqual([0, 0, 200, 20]);
  });

  it("leaves out the lines that a card around the target cuts off", () => {
    const card = document.createElement("article");
    title.replaceWith(card);
    card.append(title);
    const page = measuredPage({
      boxes: [
        [title, titleBox],
        [card, new DOMRect(0, 0, 300, 40)],
      ],
      styles: [[card, { overflowY: "hidden" }]],
      texts: [
        [
          textOf(title),
          [new DOMRect(0, 0, 200, 20), new DOMRect(0, 20, 200, 20), new DOMRect(0, 40, 200, 20)],
        ],
      ],
    });

    expect(boxOf(rectOf(title, page))).toEqual([0, 0, 200, 40]);
  });

  it("holds the letters of a text that an element inside the target draws past its box", () => {
    const words = document.createElement("span");
    words.textContent = "A title longer than its card";
    title.replaceChildren("\n  ", words, "\n");
    const page = measuredPage({
      boxes: [[title, titleBox]],
      texts: [[textOf(words), [new DOMRect(0, -5, 180, 30)]]],
    });

    expect(boxOf(rectOf(title, page))).toEqual([0, -5, 200, 30]);
  });

  it("keeps to its own box while the label of a link rolls out of a box inside it that clips", () => {
    const link = document.createElement("a");
    link.setAttribute(DATA_VE_TARGET_ATTR, "menu.0.title");
    const rollBox = document.createElement("span");
    const label = document.createElement("span");
    label.textContent = "Home";
    rollBox.append(label);
    link.append(rollBox);
    title.replaceWith(link);
    const page = measuredPage({
      boxes: [
        [link, new DOMRect(475, 43, 48, 23)],
        [rollBox, new DOMRect(475, 43, 48, 22)],
      ],
      styles: [[rollBox, { overflowY: "hidden" }]],
      texts: [[textOf(label), [new DOMRect(475, 65, 48, 21)]]],
    });

    expect(boxOf(rectOf(link, page))).toEqual([475, 43, 48, 23]);
  });

  it("holds the letters of a text that an element inside the target draws past its box when nothing between them clips", () => {
    const words = document.createElement("span");
    words.textContent = "A title longer than its card";
    const line = document.createElement("span");
    line.append(words);
    title.replaceChildren(line);
    const page = measuredPage({
      boxes: [
        [title, titleBox],
        [line, titleBox],
      ],
      texts: [[textOf(words), [new DOMRect(0, 0, 260, 20)]]],
    });

    expect(boxOf(rectOf(title, page))).toEqual([0, 0, 260, 20]);
  });

  it("measures no text of a target that holds none of its own", () => {
    title.replaceChildren(document.createElement("img"));
    const page = measuredPage({ boxes: [[title, titleBox]] });
    const rectsOf = vi.spyOn(page, "rectsOf");

    expect(boxOf(rectOf(title, page))).toEqual([0, 0, 200, 20]);
    expect(rectsOf).not.toHaveBeenCalled();
  });
});

describe("the geometry of the targets of one redraw", () => {
  let main: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
  });

  it("measures a wrapper without height of its own by the fill image it holds", () => {
    const wrapper = document.createElement("div");
    const picture = document.createElement("picture");
    const image = document.createElement("img");
    picture.append(image);
    wrapper.append(picture);
    main.append(wrapper);
    const page = measuredPage({
      boxes: [
        [wrapper, new DOMRect(40, 300, 392, 0)],
        [image, new DOMRect(40, 300, 392, 260)],
      ],
    });

    expect(measureTargets(main, page).boxOf(wrapper)).toMatchObject({
      height: 260,
      left: 40,
      top: 300,
      width: 392,
    });
  });

  it("keeps the box of a target that has one, measured once however often it is asked", () => {
    const heading = document.createElement("h2");
    main.append(heading);
    const page = measuredPage({ boxes: [[heading, new DOMRect(10, 20, 300, 40)]] });
    const boxOfElement = vi.spyOn(page, "boxOf");
    const geometry = measureTargets(main, page);

    geometry.boxOf(heading);

    expect(geometry.boxOf(heading)).toMatchObject({ height: 40, width: 300 });
    expect(boxOfElement).toHaveBeenCalledTimes(1);
  });

  it("cuts the visible area of a target by every element around it that clips", () => {
    const menu = document.createElement("nav");
    const list = document.createElement("ul");
    const item = document.createElement("li");
    list.append(item);
    menu.append(list);
    main.append(menu);
    const page = measuredPage({
      boxes: [
        [item, new DOMRect(0, 0, 200, 100)],
        [list, new DOMRect(0, 0, 150, 100)],
        [menu, new DOMRect(0, 0, 200, 40)],
      ],
      styles: [
        [list, { overflowX: "hidden" }],
        [menu, { overflowY: "auto" }],
      ],
    });
    const geometry = measureTargets(main, page);

    expect(boxOf(geometry.visibleAreaOf(geometry.boxOf(item), item))).toEqual([0, 0, 150, 40]);
    expect(geometry.isClippedAway(item)).toBe(false);
  });

  it("takes a target an element around it clips entirely as clipped away", () => {
    const menu = document.createElement("nav");
    const item = document.createElement("a");
    menu.append(item);
    main.append(menu);
    const page = measuredPage({
      boxes: [
        [item, new DOMRect(0, 60, 200, 20)],
        [menu, new DOMRect(0, 0, 200, 0)],
      ],
      styles: [[menu, { overflowY: "hidden" }]],
    });

    expect(measureTargets(main, page).isClippedAway(item)).toBe(true);
  });

  it("counts no clip of an inline element or one shown as its contents", () => {
    const wrapper = document.createElement("span");
    const item = document.createElement("a");
    wrapper.append(item);
    main.append(wrapper);
    const page = measuredPage({
      boxes: [
        [item, new DOMRect(0, 60, 200, 20)],
        [wrapper, new DOMRect(0, 0, 0, 0)],
      ],
      styles: [[wrapper, { display: "inline", overflowY: "hidden" }]],
    });

    expect(measureTargets(main, page).isClippedAway(item)).toBe(false);
  });

  it("finds the covers outside a target, and the pinned layer drawn over its top", () => {
    const cover = document.createElement("header");
    cover.setAttribute(DATA_VE_COVER_ATTR, "");
    const logo = document.createElement("span");
    cover.append(logo);
    const banner = document.createElement("div");
    const heading = document.createElement("h2");
    main.append(cover, banner, heading);
    const page = measuredPage({
      boxes: [
        [cover, new DOMRect(0, 0, 1024, 80)],
        [banner, new DOMRect(0, 80, 1024, 40)],
        [heading, new DOMRect(40, 90, 600, 200)],
      ],
      covers: [cover],
      paintedAt: ({ y }) => (y < 120 ? [banner] : [heading]),
      styles: [[banner, { position: "sticky" }]],
    });
    const geometry = measureTargets(main, page);

    expect(geometry.coversOutside(heading).map(boxOf)).toEqual([[0, 0, 1024, 80]]);
    expect(geometry.coversOutside(logo)).toEqual([]);
    expect(geometry.coversOver(heading).map(boxOf)).toEqual([
      [0, 0, 1024, 80],
      [0, 80, 1024, 40],
      [0, 80, 1024, 40],
    ]);
  });

  it("finds the covers of the page that holds the target, as a page in a frame does", () => {
    const framed = document.implementation.createHTMLDocument("framed");
    const coverOfTheFrame = framed.createElement("header");
    coverOfTheFrame.setAttribute(DATA_VE_COVER_ATTR, "");
    const heading = framed.createElement("h2");
    framed.body.append(coverOfTheFrame, heading);
    const coverAroundTheFrame = document.createElement("header");
    coverAroundTheFrame.setAttribute(DATA_VE_COVER_ATTR, "");
    main.append(coverAroundTheFrame);
    const page = measuredPage({
      boxes: [
        [coverOfTheFrame, new DOMRect(0, 0, 800, 60)],
        [coverAroundTheFrame, new DOMRect(0, 0, 1024, 120)],
        [heading, new DOMRect(40, 90, 600, 200)],
      ],
      covers: [coverOfTheFrame, coverAroundTheFrame],
    });

    expect(measureTargets(null, page).coversOutside(heading).map(boxOf)).toEqual([[0, 0, 800, 60]]);
  });

  it("takes the topmost of the targets at a point in the order the page paints them", () => {
    const below = document.createElement("p");
    const above = document.createElement("p");
    main.append(below, above);
    const point = { x: 10, y: 10 };

    expect(
      measureTargets(main, measuredPage({ paintedAt: () => [below, above] })).topmostAt(
        [below, above],
        point
      )
    ).toBe(below);
    expect(measureTargets(main, measuredPage()).topmostAt([below, above], point)).toBe(above);
  });

  it("takes the target stacked higher when the page paints only the other at the point", () => {
    const raised = document.createElement("p");
    const later = document.createElement("p");
    main.append(raised, later);
    const page = measuredPage({
      paintedAt: () => [later],
      styles: [[raised, { position: "relative", zIndex: "2" }]],
    });

    expect(measureTargets(main, page).topmostAt([raised, later], { x: 0, y: 0 })).toBe(raised);
  });
});
