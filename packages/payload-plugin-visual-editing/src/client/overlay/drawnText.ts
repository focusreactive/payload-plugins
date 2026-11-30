const HIDDEN_VISIBILITIES: ReadonlySet<string> = new Set(["hidden", "collapse"]);
const NO_FONT_SIZE = "0px";
const NO_OPACITY = "0";
const CLIP_RECT = /^rect\((.+)\)$/u;
const INSET = /^inset\(([^)]*)\)/u;
const ROUND = /\sround\s/u;
const PERCENT = "%";
const AUTO_EDGE = "auto";
const WHOLE_PERCENT = 100;
const PIXEL = 1;

const isClippedAway = (clip: string): boolean => {
  const [, edges] = CLIP_RECT.exec(clip.trim()) ?? [];
  if (edges === undefined || edges.includes(AUTO_EDGE)) return false;
  const [top = 0, right = 0, bottom = 0, left = 0] = edges
    .split(/[\s,]+/u)
    .map((edge) => Number.parseFloat(edge) || 0);
  return top >= bottom || left >= right;
};

const percentOf = (edge: string): number =>
  edge.endsWith(PERCENT) ? Number.parseFloat(edge) || 0 : 0;

const isInsetAway = (clipPath: string): boolean => {
  const [, inset] = INSET.exec(clipPath.trim()) ?? [];
  if (inset === undefined) return false;
  const [edges = ""] = inset.split(ROUND);
  const [top = 0, right = top, bottom = top, left = right] = edges
    .trim()
    .split(/\s+/u)
    .map(percentOf);
  return top + bottom >= WHOLE_PERCENT || left + right >= WHOLE_PERCENT;
};

export const hidesItsText = (style: CSSStyleDeclaration): boolean =>
  HIDDEN_VISIBILITIES.has(style.visibility) || style.fontSize === NO_FONT_SIZE;

export const hidesItsContent = (style: CSSStyleDeclaration): boolean =>
  style.opacity === NO_OPACITY || isClippedAway(style.clip) || isInsetAway(style.clipPath);

export const isSqueezedToAPixel = ({ height, width }: DOMRect): boolean =>
  width <= PIXEL && height <= PIXEL;

export const isAtMostAPixel = ({ height, width }: DOMRect): boolean =>
  width <= PIXEL || height <= PIXEL;
