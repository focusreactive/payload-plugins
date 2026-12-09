import { link, paragraph, text } from "../translation-path/fixtures/lexical.js";
import type { Shape } from "./Corpus.types.js";

const BOLD = 1;
const ITALIC = 2;

const lineBreak = { type: "linebreak", version: 1 };

const boldFocusInside: Shape = ({ lead, focus, tail }) => {
  return paragraph([text(lead), text(focus, BOLD), text(tail)]);
};

const linkAtTheEnd: Shape = ({ lead, focus, tail }) => {
  return paragraph([text(lead), link("https://example.com/details", [text(focus + tail)])]);
};

const italicLeadOverALineBreak: Shape = ({ lead, focus, tail }) => {
  return paragraph([text(lead, ITALIC), lineBreak, text(focus, BOLD), text(tail)]);
};

export const SHAPES: readonly Shape[] = [boldFocusInside, linkAtTheEnd, italicLeadOverALineBreak];
