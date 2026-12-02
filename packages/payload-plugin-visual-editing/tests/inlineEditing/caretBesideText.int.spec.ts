import { afterEach, describe, expect, it } from "vitest";

import { placeCaretAtPoint, textPositionAtPoint } from "../../src/client/caret";

describe("a caret put by the pointer in the padding beside a line of text", () => {
  const TEXT = "Storefronts that combine";
  let element: HTMLElement;
  let node: Text;

  const draw = () => {
    document.body.innerHTML = "";
    element = document.createElement("h1");
    element.textContent = TEXT;
    document.body.append(element);
    node = element.firstChild as Text;
    // Chrome answers offset 0 of the text node for a point in the element's padding, and the end of the line
    // for a point on the line's last glyph.
    Object.assign(document, {
      caretPositionFromPoint: (x: number) => ({
        offset: x >= 116 && x <= 482 ? TEXT.length : 0,
        offsetNode: node,
      }),
    });
    Object.assign(Range.prototype, {
      getClientRects: () => [new DOMRect(116, 142, 366, 17)],
    });
  };

  afterEach(() => {
    Reflect.deleteProperty(document, "caretPositionFromPoint");
    Reflect.deleteProperty(Range.prototype, "getClientRects");
    document.getSelection()?.removeAllRanges();
    document.body.innerHTML = "";
  });

  it("is at the end of the text when the point is right of the line", () => {
    draw();
    const point = { x: 495, y: 151 };

    expect(textPositionAtPoint(document, [node], point)).toEqual({
      isAtStart: false,
      offset: TEXT.length,
    });
    placeCaretAtPoint(element, point);
    expect(document.getSelection()?.anchorOffset).toBe(TEXT.length);
  });

  it("is at the start of the text when the point is left of the line", () => {
    draw();

    expect(textPositionAtPoint(document, [node], { x: 90, y: 151 })?.offset).toBe(0);
  });

  it("keeps the browser's offset when the point is on the text", () => {
    draw();
    Object.assign(document, { caretPositionFromPoint: () => ({ offset: 7, offsetNode: node }) });
    const point = { x: 200, y: 151 };

    expect(textPositionAtPoint(document, [node], point)?.offset).toBe(7);
    placeCaretAtPoint(element, point);
    expect(document.getSelection()?.anchorOffset).toBe(7);
  });
});
