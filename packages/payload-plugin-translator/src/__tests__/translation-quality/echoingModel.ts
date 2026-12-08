import type { AskModel } from "../../translation-providers/shared/AskModel.provider.js";
import type { Sections } from "../../translation-providers/shared/wire/sections.js";

type Edit = (value: string, key: string) => string;

const unchanged: Edit = (value) => {
  return value;
};

const mapped = (section: Record<string, string>, edit: Edit): Record<string, string> => {
  return Object.fromEntries(Object.entries(section).map(([key, value]) => [key, edit(value, key)]));
};

export function echoingModel(edits: { marked?: Edit; plain?: Edit } = {}): AskModel {
  return async ({ userContent }) => {
    const sent = JSON.parse(userContent) as Sections;
    return JSON.stringify({
      marked: mapped(sent.marked, edits.marked ?? unchanged),
      plain: mapped(sent.plain, edits.plain ?? unchanged),
    });
  };
}
