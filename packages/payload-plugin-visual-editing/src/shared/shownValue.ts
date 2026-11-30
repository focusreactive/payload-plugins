import type { MarkedValue } from "./shared.js";

import { leadingWhitespaceOfPayload, valueLengthOfPayload } from "./shared.js";
import { payloadOf, textAfterMarker, withoutMarker } from "./stegaText.js";

export type TemplateEdges = { before: string; after: string };

export type EditEdges = {
  aroundTheValue: TemplateEdges;
  outside: TemplateEdges;
  indentedBy: string;
};

const NO_EDGES: TemplateEdges = { after: "", before: "" };

const LEADING_WHITESPACE = /^\s*/u;

const TRAILING_WHITESPACE = /\s*$/u;

const WHITESPACE_RUN = /\s+/gu;

const CARRIAGE_RETURN = /\r\n?/gu;

const LINE_FEED = "\n";

const leadingWhitespaceOf = (text: string): string => LEADING_WHITESPACE.exec(text)?.[0] ?? "";

const trailingWhitespaceOf = (text: string): string => TRAILING_WHITESPACE.exec(text)?.[0] ?? "";

export const leadingWhitespaceCountOf = (value: string): number =>
  leadingWhitespaceOf(value).length;

const leadingOfTheValueMarkedIn = (original: string): number =>
  leadingWhitespaceOfPayload(payloadOf(original));

export const templateEdgesOf = (
  shown: string,
  original: string,
  leadingOfTheValue = leadingOfTheValueMarkedIn(original)
): TemplateEdges => {
  const leading = leadingWhitespaceOf(shown);
  const before = leading.slice(0, Math.max(0, leading.length - leadingOfTheValue));
  const trailing = trailingWhitespaceOf(textAfterMarker(original) ?? shown);
  const isBesideTheValue =
    shown.endsWith(trailing) && shown.length - trailing.length >= before.length;
  return { after: isBesideTheValue ? trailing : "", before };
};

const valueBetween = (shown: string, { after, before }: TemplateEdges): string =>
  shown.slice(before.length, shown.length - after.length);

export const valueShownIn = (original: string): string => {
  const shown = withoutMarker(original);
  return valueBetween(shown, templateEdgesOf(shown, original));
};

const lengthAsTheBrowserParsesIt = (value: string): number =>
  value.replaceAll(CARRIAGE_RETURN, LINE_FEED).length;

export const markedValueOf = (value: string): MarkedValue => ({
  leadingWhitespace: leadingWhitespaceCountOf(value),
  length: lengthAsTheBrowserParsesIt(value),
});

export const showsTheWholeValue = (original: string, payload = payloadOf(original)): boolean => {
  const length = valueLengthOfPayload(payload);
  if (length === null) return true;
  const shown = withoutMarker(original);
  const edges = templateEdgesOf(shown, original, leadingWhitespaceOfPayload(payload));
  return lengthAsTheBrowserParsesIt(valueBetween(shown, edges)) === length;
};

export const edgesLeftIn = (text: string, { after, before }: TemplateEdges): TemplateEdges => ({
  after: trailingWhitespaceOf(text).slice(0, after.length),
  before: leadingWhitespaceOf(text).slice(0, before.length),
});

export const valueIn = (text: string, edges: TemplateEdges): string => {
  const { after, before } = edgesLeftIn(text, edges);
  return text.slice(before.length, Math.max(before.length, text.length - after.length));
};

export const shownTextOf = (value: string, { after, before }: TemplateEdges): string =>
  `${before}${value}${after}`;

export const edgesOfAnEditIn = (aroundTheValue: TemplateEdges, editedElement: Element): EditEdges =>
  editedElement.childElementCount === 0
    ? { aroundTheValue, indentedBy: aroundTheValue.before, outside: NO_EDGES }
    : { aroundTheValue, indentedBy: "", outside: aroundTheValue };

export const leadingOfTheValueEditedIn = (text: string, indent: string): number =>
  leadingWhitespaceCountOf(text.startsWith(indent) ? text.slice(indent.length) : text);

export const comparableText = (text: string): string => text.replaceAll(WHITESPACE_RUN, " ").trim();
