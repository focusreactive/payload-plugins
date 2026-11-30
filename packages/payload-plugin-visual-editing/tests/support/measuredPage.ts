import type { Measure, Point } from "../../src/client/overlay/targetGeometry";

export type Style = Partial<
  Pick<
    CSSStyleDeclaration,
    "contain" | "display" | "opacity" | "overflowX" | "overflowY" | "position" | "zIndex"
  >
>;

export type PageOfRects = {
  boxes?: Iterable<readonly [Element, DOMRect]>;
  texts?: Iterable<readonly [Text, readonly DOMRect[]]>;
  styles?: Iterable<readonly [Element, Style]>;
  covers?: readonly Element[];
  paintedAt?: (point: Point) => readonly Element[];
};

export type MeasuredPage = Measure & { draw(element: Element, box: DOMRect): void };

const NO_BOX = new DOMRect(0, 0, 0, 0);

const styleOfAnElement = (style: Style = {}): CSSStyleDeclaration =>
  Object.assign(Object.create(null) as CSSStyleDeclaration, {
    contain: "",
    display: "block",
    filter: "none",
    getPropertyValue: () => "",
    isolation: "auto",
    opacity: "1",
    overflowX: "visible",
    overflowY: "visible",
    position: "static",
    transform: "none",
    willChange: "auto",
    zIndex: "auto",
    ...style,
  });

export const measuredPage = ({
  boxes = [],
  covers = [],
  paintedAt = () => [],
  styles = [],
  texts = [],
}: PageOfRects = {}): MeasuredPage => {
  const boxOfElement = new Map(boxes);
  const rectsOfText = new Map(texts);
  const styleOfElement = new Map(styles);
  return {
    boxOf: (element) => boxOfElement.get(element) ?? NO_BOX,
    coversIn: (doc) => covers.filter((cover) => cover.ownerDocument === doc),
    measuresText: () => true,
    paintedAt,
    rectsOf: (node) =>
      [...rectsOfText].flatMap(([text, rects]) => (node.contains(text) ? rects : [])),
    draw: (element, box) => {
      boxOfElement.set(element, box);
    },
    styleOf: (element) => styleOfAnElement(styleOfElement.get(element)),
  };
};
