import type { DocumentRunState } from "../../../../types/wire/DocumentRunState.js";
import type { BarInput, BarState, IdleBarState } from "./BarState.types.js";

function idleStateOf({ abilities, plan }: Pick<BarInput, "abilities" | "plan">): IdleBarState {
  if (!abilities.translate) return { kind: "no-right" };
  if (plan === null || plan.locales.every(({ offer }) => offer.kind === "none")) {
    return { kind: "nothing-tickable" };
  }
  if (plan.ticked.length === 0) return { kind: "nothing-ticked" };
  const unanswered = plan.ticked.find((locale) => locale.unanswered);
  if (unanswered) return { kind: "unanswered", locale: unanswered.locale };
  const empty = plan.ticked.find((locale) => locale.edited && locale.fields === 0);
  if (empty) return { kind: "empty-pick", locale: empty.locale };
  return { kind: "ready", locales: plan.ticked.map(({ locale }) => locale), fields: plan.fields };
}

function runBarStateOf(input: BarInput, run: DocumentRunState): BarState {
  const { locales, undelivered, queuedAt } = run;
  switch (run.status) {
    case "queued":
      return { kind: "queued", locales, undelivered, queuedAt };
    case "running": {
      const delivered = locales.length - undelivered.length;
      return {
        kind: "translating",
        locales,
        undelivered,
        queuedAt,
        current: run.current,
        position: delivered + 1,
      };
    }
    case "failed": {
      const { failedLocale, message } = run;
      return {
        kind: "failed",
        failedLocale,
        message,
        retry: undelivered,
        idle: idleStateOf(input),
      };
    }
  }
}

export function barStateOf(input: BarInput): BarState {
  const { data, isError } = input.read;
  if (isError) return { kind: "unread" };
  if (data === undefined) return { kind: "loading" };
  return data.run === null ? idleStateOf(input) : runBarStateOf(input, data.run);
}
