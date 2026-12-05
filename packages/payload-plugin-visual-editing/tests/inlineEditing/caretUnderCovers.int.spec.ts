import { afterEach, describe, expect, it } from "vitest";

import { letPointerThroughCovers, placeCaretAtPoint } from "../../src/client/caret";

describe("a caret put by the pointer under a layer the page stretched over the text", () => {
  let cover: HTMLElement;
  let text: HTMLElement;

  const draw = () => {
    document.body.innerHTML = "";
    cover = document.createElement("div");
    text = document.createElement("p");
    text.textContent = "Storefronts that combine";
    document.body.append(cover, text);
    const node = text.firstChild as Text;
    Object.assign(document, {
      caretPositionFromPoint: () =>
        cover.style.pointerEvents === "none"
          ? { offset: 10, offsetNode: node }
          : { offset: 0, offsetNode: cover },
      elementsFromPoint: () => (cover.style.pointerEvents === "none" ? [text] : [cover, text]),
    });
  };

  afterEach(() => {
    Reflect.deleteProperty(document, "caretPositionFromPoint");
    Reflect.deleteProperty(document, "elementsFromPoint");
    document.getSelection()?.removeAllRanges();
    document.body.innerHTML = "";
  });

  it("is where the pointer is in the text, and the layer is as it was afterwards", () => {
    draw();
    cover.style.pointerEvents = "auto";

    placeCaretAtPoint(text, { x: 5, y: 5 });

    expect(document.getSelection()?.anchorOffset).toBe(10);
    expect(cover.style.pointerEvents).toBe("auto");
  });

  it("lets the pointer through the layers over the text while it is over the text, and not after", () => {
    draw();
    text.getBoundingClientRect = () => new DOMRect(0, 0, 100, 20);
    const stop = letPointerThroughCovers(text);

    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 5, clientY: 5 }));
    expect(cover.style.pointerEvents).toBe("none");

    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 500, clientY: 500 }));
    expect(cover.style.pointerEvents).toBe("");

    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 5, clientY: 5 }));
    stop();
    expect(cover.style.pointerEvents).toBe("");
  });

  it("lets the pointer through on the press itself, with no move before it, as a touch has", () => {
    draw();
    text.getBoundingClientRect = () => new DOMRect(0, 0, 100, 20);
    const stop = letPointerThroughCovers(text);

    document.dispatchEvent(new MouseEvent("pointerdown", { clientX: 5, clientY: 5 }));
    expect(cover.style.pointerEvents).toBe("none");

    stop();
    expect(cover.style.pointerEvents).toBe("");
  });
});

describe("the layers of the plugin over an edited text", () => {
  afterEach(() => {
    Reflect.deleteProperty(document, "elementsFromPoint");
    document.body.innerHTML = "";
  });

  it("never get the pointer taken from them, so a press on a toolbar button is its own", () => {
    document.body.innerHTML = "";
    const text = document.createElement("p");
    text.textContent = "Storefronts that combine";
    const toolbar = document.createElement("div");
    toolbar.setAttribute("data-ve-layer", "toolbar");
    const pageCover = document.createElement("div");
    document.body.append(pageCover, toolbar, text);
    text.getBoundingClientRect = () => new DOMRect(0, 0, 100, 20);
    Object.assign(document, { elementsFromPoint: () => [toolbar, pageCover, text] });
    const stop = letPointerThroughCovers(text);

    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 5, clientY: 5 }));

    expect(toolbar.style.pointerEvents).toBe("");
    expect(pageCover.style.pointerEvents).toBe("none");
    stop();
  });

  it("are not let through for the question of where the caret goes", () => {
    document.body.innerHTML = "";
    const text = document.createElement("p");
    text.textContent = "Storefronts that combine";
    const toolbar = document.createElement("div");
    toolbar.setAttribute("data-ve-layer", "toolbar");
    document.body.append(toolbar, text);
    const node = text.firstChild as Text;
    const seen: string[] = [];
    Object.assign(document, {
      caretPositionFromPoint: () => {
        seen.push(toolbar.style.pointerEvents);
        return { offset: 0, offsetNode: toolbar };
      },
      elementsFromPoint: () => [toolbar, text],
    });

    placeCaretAtPoint(text, { x: 5, y: 5 }, [node]);

    expect(seen.every((value) => value === "")).toBe(true);
    Reflect.deleteProperty(document, "caretPositionFromPoint");
  });
});
