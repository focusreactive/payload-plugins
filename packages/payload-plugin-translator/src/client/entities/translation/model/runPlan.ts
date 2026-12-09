import type { LocaleState, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import { isLiveRun } from "./documentPanelStatus.js";
import { checkStateOfCounts, initialSelection } from "./fieldSelection.js";
import { allAddresses } from "./fieldTree.js";
import { listAnswersFor } from "./listAnswers.js";
import { type LocaleRow, localeRowOf, treeModeOf } from "./localeRow.js";
import type { LocalePick, RunDraft } from "./RunDraft.types.js";
import type { PlanInput, PlannedLocale, RunPlan } from "./RunPlan.types.js";
import { runOfferOf } from "./runOffer.js";
import { runScopeOf } from "./runScope.js";
import { withWholeParts } from "./wholeParts.js";

type Planning = {
  state: LocaleState;
  tree: readonly TreeNode[];
  offered: boolean;
  draft: RunDraft;
};

const listsOf = (state: LocaleState): LeafAddress[] => {
  return (state.rows?.unlinkedLists ?? []).map(({ address }) => address);
};

function defaultPickOf(state: LocaleState, tree: readonly TreeNode[]): LocalePick {
  const verdicts = state.content.kind === "tracked" ? state.content.verdicts : {};
  const wholes = [...(state.rows?.missingRows ?? []), ...listsOf(state)];
  return { selection: withWholeParts(initialSelection(tree, verdicts), tree, wholes), answers: {} };
}

function pickInDraft({ state, tree, draft }: Planning): LocalePick | null {
  const stored = draft.locales[state.locale];
  if (stored?.kind !== "fields") return null;
  const leaves: ReadonlySet<LeafAddress> = new Set(allAddresses(tree));
  const selection = new Set([...stored.pick.selection].filter((address) => leaves.has(address)));
  return { selection, answers: stored.pick.answers };
}

function plainRowOf({ state, offered, draft }: Planning, row: LocaleRow, total: number) {
  const stored = draft.locales[state.locale];
  const ticked = stored?.kind === "whole" ? stored.ticked : row.kind === "not-translated";
  return {
    locale: state.locale,
    row: row.kind,
    offered,
    check: ticked ? "checked" : "unchecked",
    pick: null,
    unanswered: false,
    scope: { kind: "whole", answers: {} },
    fields: ticked ? total : 0,
    total,
  } satisfies PlannedLocale;
}

function fieldsRowOf(planning: Planning, row: LocaleRow, total: number): PlannedLocale {
  const { state, tree, offered } = planning;
  const fallback = defaultPickOf(state, tree);
  const pick = pickInDraft(planning) ?? fallback;
  const { toSend, unanswered } = listAnswersFor(pick.selection, tree, listsOf(state), pick.answers);
  const staleDefault = row.kind === "behind" ? fallback.selection : null;
  const scope = runScopeOf({ selection: pick.selection, staleDefault, tree, answers: toSend });
  const fields = pick.selection.size;
  const check = checkStateOfCounts(fields, total);
  return {
    locale: state.locale,
    row: row.kind,
    offered,
    check,
    pick,
    unanswered,
    scope,
    fields,
    total,
  };
}

function plannedOf(planning: Planning): PlannedLocale {
  const row = localeRowOf(planning.state);
  const total = allAddresses(planning.tree).length;
  if (treeModeOf(row) === "pick" && total > 0) return fieldsRowOf(planning, row, total);
  return plainRowOf(planning, row, total);
}

export function runPlanOf({ state, abilities, draft }: PlanInput): RunPlan {
  const live = isLiveRun(state.run);
  const locales = state.locales.map((locale) => {
    const offered = !live && runOfferOf(localeRowOf(locale), abilities);
    return plannedOf({ state: locale, tree: state.tree, offered, draft });
  });
  const ticked = locales.filter(({ offered, check }) => offered && check !== "unchecked");
  const fields = ticked.reduce((sum, locale) => sum + locale.fields, 0);
  const upToDate = state.locales.every((locale) => localeRowOf(locale).kind === "up-to-date");
  return { live, locales, ticked, fields, upToDate };
}
