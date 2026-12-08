import type { UnlinkedList } from "../../../../types/wire/DocumentTranslationState.js";
import { plural } from "../../../shared/lib/text/plural.js";
import type { ListAnswer } from "./DocumentEnqueue.types.js";

const SKIPPED_UNTIL_CHOSEN =
  "made by hand, so translation skips them until you choose what to do with them.";

export const UNMATCHED_LEGEND =
  "Made by hand, so translation skips them until you choose what to do with them.";

export const ANSWER_LABEL: Readonly<Record<ListAnswer, string>> = {
  append: "Add after them",
  replace: "Replace them",
};

export const PICKING_HINT = "choose what to do with the blocks that don't match";

export function unmatchedTag(blocks: number): { count: number | undefined; word: string } {
  return blocks === 1
    ? { count: undefined, word: "Doesn't match" }
    : { count: blocks, word: "Don't match" };
}

export function unmatchedMeaning(blocks: number): string {
  const count = blocks === 1 ? "" : `${blocks} `;
  return `${count}${unmatchedTag(blocks).word}: ${SKIPPED_UNTIL_CHOSEN}`;
}

export function unansweredReason(locale: string): string {
  return `Choose what to do with the blocks that don't match in ${locale}.`;
}

export function consequenceOf(
  answer: ListAnswer,
  { sourceRows, targetRows }: Pick<UnlinkedList, "sourceRows" | "targetRows">,
  original: string
): string {
  if (answer === "append") {
    const added = plural(sourceRows, `${original} block is`, `${original} blocks are`);
    const these = targetRows === 1 ? "this one" : `these ${targetRows}`;
    return `${added} translated and added after ${these}. Expect repeats.`;
  }
  const these = targetRows === 1 ? "This block is" : `These ${targetRows} blocks are`;
  const by = plural(sourceRows, `translated ${original} block`, `translated ${original} blocks`);
  return `${these} replaced by the ${by}. Blocks made by hand are lost.`;
}
