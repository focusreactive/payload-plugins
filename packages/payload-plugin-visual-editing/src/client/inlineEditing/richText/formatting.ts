import type { VeRichTextFormats } from "../../../shared/richText/formats.js";

import {
  BOLD_FORMAT,
  CODE_FORMAT,
  ITALIC_FORMAT,
  STRIKETHROUGH_FORMAT,
  SUBSCRIPT_FORMAT,
  SUPERSCRIPT_FORMAT,
  UNDERLINE_FORMAT,
} from "../../../shared/richText/formats.js";

export const TEXT_FORMATS = [
  "bold",
  "italic",
  "underline",
  "strikethrough",
  "subscript",
  "superscript",
  "code",
] as const;

export type TextFormat = (typeof TEXT_FORMATS)[number];

export const PARAGRAPH = "paragraph" as const;
export const QUOTE = "quote" as const;

export const HEADING_TYPES = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;

export type HeadingType = (typeof HEADING_TYPES)[number];

export const LIST_TYPES = ["number", "bullet", "check"] as const;

export type ListType = (typeof LIST_TYPES)[number];

export type BlockType = typeof PARAGRAPH | typeof QUOTE | HeadingType | ListType;

export type ShownLink = { url: string; newTab: boolean };

export type ShownFormats = {
  block: BlockType | null;
  textFormats: Readonly<Record<TextFormat, boolean>>;
  link: ShownLink | null;
};

const BIT_OF_FORMAT: Readonly<Record<TextFormat, number>> = {
  bold: BOLD_FORMAT,
  code: CODE_FORMAT,
  italic: ITALIC_FORMAT,
  strikethrough: STRIKETHROUGH_FORMAT,
  subscript: SUBSCRIPT_FORMAT,
  superscript: SUPERSCRIPT_FORMAT,
  underline: UNDERLINE_FORMAT,
};

export const NO_TEXT_FORMATS: Readonly<Record<TextFormat, boolean>> = {
  bold: false,
  code: false,
  italic: false,
  strikethrough: false,
  subscript: false,
  superscript: false,
  underline: false,
};

export const isHeadingType = (type: string): type is HeadingType =>
  (HEADING_TYPES as readonly string[]).includes(type);

export const isListType = (type: string): type is ListType =>
  (LIST_TYPES as readonly string[]).includes(type);

export const textFormatsOf = ({ textFormats }: VeRichTextFormats): TextFormat[] =>
  TEXT_FORMATS.filter((format) => (textFormats & BIT_OF_FORMAT[format]) !== 0);

const BLOCK_TYPES: readonly BlockType[] = [PARAGRAPH, ...HEADING_TYPES, ...LIST_TYPES, QUOTE];

const isOffered = (type: BlockType, { hasQuotes, headings, lists }: VeRichTextFormats): boolean => {
  if (isHeadingType(type)) return headings.includes(type);
  if (isListType(type)) return lists.includes(type);
  return type === QUOTE && hasQuotes;
};

export const blockTypesOf = (formats: VeRichTextFormats): BlockType[] => {
  const offered = BLOCK_TYPES.filter((type) => isOffered(type, formats));
  return offered.length === 0 ? [] : [PARAGRAPH, ...offered];
};
