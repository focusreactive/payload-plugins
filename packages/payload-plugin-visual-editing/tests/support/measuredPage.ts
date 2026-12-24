import type { Measure, Point } from "../../src/client/overlay/targetGeometry";

export type Style = Partial<
  Pick<
    CSSStyleDeclaration,
    | "backgroundColor"
    | "contain"
    | "display"
    | "opacity"
    | "overflowX"
    | "overflowY"
    | "position"
    | "zIndex"
  >
>;

export type PageOfRects = {
  boxes?: Iterable<readonly [Element, DOMRect]>;
  texts?: Iterable<readonly [Text, readonly DOMRect[]]>;
  styles?: Iterable<readonly [Element, Style]>;
  covers?: readonly Element[];
  paintedAt?: (point: Point) => readonly Element[];
  measuresText?: boolean;
};

export type MeasuredPage = Measure & { draw(element: Element, box: DOMRect): void };

const NO_BOX = new DOMRect(0, 0, 0, 0);

const styleOfAnElement = (style: Style = {}): CSSStyleDeclaration =>
  Object.assign(Object.create(null) as CSSStyleDeclaration, {
    backgroundColor: "rgba(0, 0, 0, 0)",
    backgroundImage: "none",
    boxShadow: "none",
    clip: "auto",
    clipPath: "none",
    contain: "",
    content: "none",
    display: "block",
    filter: "none",
    fontSize: "16px",
    getPropertyValue: () => "",
    isolation: "auto",
    maskImage: "none",
    opacity: "1",
    overflowX: "visible",
    overflowY: "visible",
    position: "static",
    transform: "none",
    visibility: "visible",
    willChange: "auto",
    zIndex: "auto",
    ...style,
  });

export const measuredPage = ({
  boxes = [],
  covers = [],
  measuresText = true,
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
    measuresText: () => measuresText,
    paintedAt,
    rectsOf: (node) =>
      [...rectsOfText].flatMap(([text, rects]) => (node.contains(text) ? rects : [])),
    draw: (element, box) => {
      boxOfElement.set(element, box);
    },
    styleOf: (element) => styleOfAnElement(styleOfElement.get(element)),
  };
};
