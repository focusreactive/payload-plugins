import { andList } from "../../../shared/lib/text/andList.js";
import { plural } from "../../../shared/lib/text/plural.js";
import { replacesFailedRun } from "./failedRunText.js";
import type { LocaleRow } from "./localeRow.js";
import type { RebuildTarget, RebuildWords } from "./RebuildWords.types.js";

type Loss = "edits" | "by-hand" | "nothing";

const NO_TARGET = "Tick a locale to rebuild";

export function rebuildConsequences(owner: string): string {
  return `Every text is translated again, and blocks that exist only in ${owner} are removed; fields that are not translated keep their values.`;
}

function lossOf(row: LocaleRow["kind"]): Loss {
  if (row === "written-by-hand") return "by-hand";
  return row === "not-translated" ? "nothing" : "edits";
}

function lossSentence(loss: Loss, labels: readonly string[]): string {
  const named = andList(labels);
  const many = labels.length > 1;
  switch (loss) {
    case "edits":
      return `Edits made in ${named} are lost.`;
    case "by-hand":
      return many
        ? `${named} were written by hand and are replaced.`
        : `${named} was written by hand and is replaced.`;
    case "nothing":
      return many ? `${named} have no translation yet.` : `${named} has no translation yet.`;
  }
}

export function rebuildWords(
  targets: readonly RebuildTarget[],
  original: string,
  untranslated: readonly string[]
): RebuildWords {
  const [only] = targets;
  const named =
    targets.length === 1 && only ? only.label : plural(targets.length, "locale", "locales");
  const losses = (["edits", "by-hand", "nothing"] as const)
    .map(
      (loss) =>
        [loss, targets.filter(({ row }) => lossOf(row) === loss).map(({ label }) => label)] as const
    )
    .filter(([, labels]) => labels.length > 0)
    .map(([loss, labels]) => lossSentence(loss, labels));
  const consequence = [
    `The whole document is translated anew, even where only some fields are ticked, and its blocks are replaced by the ${original} blocks.`,
    ...losses,
    ...(untranslated.length > 0 ? [replacesFailedRun(untranslated)] : []),
  ].join(" ");
  const item =
    targets.length === 0
      ? { label: `Rebuild from ${original}…`, reason: NO_TARGET }
      : { label: `Rebuild ${named} from ${original}…`, reason: null };
  return {
    question: `Rebuild ${named} from ${original}?`,
    consequence,
    confirm: `Rebuild ${named}`,
    item,
  };
}
