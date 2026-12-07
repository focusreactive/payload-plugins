import type { LocaleState, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import { hasLiveRun } from "./documentPanelStatus.js";
import { initialSelection, selectedInTreeOrder } from "./fieldSelection.js";
import type { FieldSelection } from "./FieldSelection.types.js";
import { allAddresses } from "./fieldTree.js";
import { listAnswersFor } from "./listAnswers.js";
import { localeRowOf, treeModeOf } from "./localeRow.js";
import type { LocalePick, RunDraft } from "./RunDraft.types.js";
import type { RunOffer } from "./RunOffer.types.js";
import type { PlanInput, PlannedLocale, RunPlan, RunScope } from "./RunPlan.types.js";
import { runOfferOf } from "./runOffer.js";
import { withWholeParts } from "./wholeParts.js";

const NONE: RunOffer = { kind: "none" };

type Planning = {
  state: LocaleState;
  tree: readonly TreeNode[];
  offer: RunOffer;
  draft: RunDraft;
};

const listsOf = (state: LocaleState): LeafAddress[] => {
  return (state.rows?.unlinkedLists ?? []).map(({ address }) => address);
};

const sameSelection = (a: FieldSelection, b: FieldSelection): boolean => {
  return a.size === b.size && [...a].every((address) => b.has(address));
};

function defaultPickOf(state: LocaleState, tree: readonly TreeNode[]): LocalePick {
  const verdicts = state.content.kind === "tracked" ? state.content.verdicts : {};
  const wholes = [...(state.rows?.missingRows ?? []), ...listsOf(state)];
  return { selection: withWholeParts(initialSelection(tree, verdicts), tree, wholes), answers: {} };
}

function pickOf(state: LocaleState, tree: readonly TreeNode[], draft: RunDraft) {
  const fallback = defaultPickOf(state, tree);
  const stored = draft.editedPicks[state.locale];
  if (stored === undefined) return { pick: fallback, edited: false };
  const leaves: ReadonlySet<LeafAddress> = new Set(allAddresses(tree));
  const selection = new Set([...stored.selection].filter((address) => leaves.has(address)));
  const edited =
    !sameSelection(selection, fallback.selection) || Object.keys(stored.answers).length > 0;
  return { pick: { selection, answers: stored.answers }, edited };
}

function plannedOf({ state, tree, offer, draft }: Planning): PlannedLocale {
  const row = localeRowOf(state);
  const total = allAddresses(tree).length;
  const ticked =
    offer.kind === "offered" && (draft.tickOverrides[state.locale] ?? offer.defaultTicked);
  const base = { locale: state.locale, offer, ticked, total, unanswered: false };
  const whole = { ...base, edited: false, scope: { kind: "whole" } as const, fields: total };
  if (treeModeOf(row) !== "pick") return { ...whole, pick: null };

  const { pick, edited } = pickOf(state, tree, draft);
  if (!edited) {
    const behind =
      row.kind === "behind" && offer.kind === "offered" && offer.defaultScope === "behind";
    if (!behind) return { ...whole, pick };
    const { changed, empty, added } = row.drift;
    return { ...whole, pick, scope: { kind: "behind" }, fields: changed + empty + added };
  }

  const { toSend, unanswered } = listAnswersFor(pick.selection, tree, listsOf(state), pick.answers);
  const addresses = selectedInTreeOrder(tree, pick.selection);
  const scope: RunScope = { kind: "leaves", addresses, answers: toSend };
  return { ...base, pick, edited, unanswered, scope, fields: addresses.length };
}

export function runPlanOf({ state, abilities, draft }: PlanInput): RunPlan {
  const live = hasLiveRun(state.locales);
  const offerOf = (locale: LocaleState): RunOffer => {
    return live ? NONE : runOfferOf(localeRowOf(locale), abilities);
  };
  const locales = state.locales.map((locale) =>
    plannedOf({ state: locale, tree: state.tree, offer: offerOf(locale), draft })
  );
  const ticked = locales.filter((locale) => locale.ticked);
  const fields = ticked.reduce((sum, locale) => sum + locale.fields, 0);
  return { live, locales, ticked, fields };
}
