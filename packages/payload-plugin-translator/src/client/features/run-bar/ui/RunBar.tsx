"use client";

import { type ReactNode, useState } from "react";

import {
  type BarState,
  type LabelOf,
  type LocaleLabel,
  type RunPlan,
  rebuildWords,
} from "../../../entities/translation/index.js";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog/index.js";
import type { MenuItem } from "../../../shared/ui/MoreMenu/index.js";
import { BarLine } from "./BarLine.js";
import { FailedControls } from "./FailedControls.js";
import { IdleControls } from "./IdleControls.js";
import { LiveControls } from "./LiveControls.js";
import type { RebuildQuestion } from "./RebuildQuestion.types.js";
import type { RunCommands } from "./RunCommands.types.js";
import { useFocusKeptInBar } from "./useFocusKeptInBar.js";

import styles from "./styles.module.scss";

const WAIT_FOR_THE_RUN = "Wait until the current run finishes.";

type RunBarProps = {
  state: BarState;
  plan: RunPlan | null;
  commands: RunCommands;
  labelOf: (locale: string) => string;
  original: string;
  now: Date;
};

type ContentsProps = Omit<RunBarProps, "original"> & {
  rebuild: MenuItem;
  untranslated: readonly LocaleLabel[];
};

function Contents({
  state,
  plan,
  commands,
  labelOf,
  now,
  rebuild,
  untranslated,
}: ContentsProps): ReactNode {
  switch (state.kind) {
    case "loading":
      return <BarLine text="Reading the translations…" tone="status" />;
    case "unread":
    case "no-right":
      return null;
    case "queued":
    case "translating":
      return <LiveControls state={state} commands={commands} labelOf={labelOf} now={now} />;
    case "failed":
      return (
        <FailedControls
          state={state}
          plan={plan}
          commands={commands}
          labelOf={labelOf}
          rebuild={rebuild}
          untranslated={untranslated}
        />
      );
    case "nothing-joinable":
    case "up-to-date":
    case "nothing-ticked":
    case "unanswered":
    case "ready":
      return (
        plan && (
          <IdleControls
            state={state}
            plan={plan}
            commands={commands}
            labelOf={labelOf}
            rebuild={rebuild}
          />
        )
      );
  }
  const unhandled: never = state;
  return unhandled;
}

function questionOf(plan: RunPlan | null, labelOf: LabelOf): RebuildQuestion {
  return (plan?.ticked ?? []).map(({ locale, row }) => ({
    code: locale,
    label: labelOf(locale),
    row,
  }));
}

export function RunBar(props: RunBarProps) {
  const { state, plan, commands, labelOf, original } = props;
  const [asking, setAsking] = useState<RebuildQuestion | null>(null);
  const keptFocus = useFocusKeptInBar();
  const hidden = state.kind === "unread" || state.kind === "no-right";
  if (hidden && commands.error === null) return null;

  const untranslated = state.kind === "failed" ? state.retry.map(labelOf) : [];
  const question = questionOf(plan, labelOf);
  const offer = rebuildWords(question, original, untranslated);
  const rebuild: MenuItem = { ...offer.item, onSelect: () => setAsking(question) };
  const words = asking && rebuildWords(asking, original, untranslated);
  const live = state.kind === "queued" || state.kind === "translating";

  return (
    <section className={styles.bar} aria-label="Translation run" {...keptFocus}>
      <div className={styles.controls}>
        {commands.error && <BarLine text={commands.error.message} tone="alert" />}
        <Contents {...props} rebuild={rebuild} untranslated={untranslated} />
      </div>
      {asking && words && (
        <ConfirmDialog
          question={words.question}
          consequence={words.consequence}
          confirmLabel={words.confirm}
          confirmReason={live || commands.pending !== null ? WAIT_FOR_THE_RUN : null}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            setAsking(null);
            commands.rebuild(asking.map(({ code }) => code));
          }}
        />
      )}
    </section>
  );
}
