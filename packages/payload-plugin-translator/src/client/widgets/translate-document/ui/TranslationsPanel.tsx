"use client";

import type { UseQueryResult } from "@tanstack/react-query";

import type {
  DocumentTranslationState,
  LocaleState,
} from "../../../../types/wire/DocumentTranslationState";
import type { LocaleCode } from "../../../../types/wire/primitives";
import {
  type DocumentAddress,
  type LocaleChoice,
  type RunPlan,
  TagLegend,
  barStateOf,
  localeRowOf,
  runPlanOf,
} from "../../../entities/translation/index";
import { RunBar, useRunCommands } from "../../../features/run-bar/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import { useCurrentMinute } from "../../../shared/lib/time/useCurrentMinute";
import hit from "../../../shared/ui/HitArea/styles.module.scss";
import IconButton from "../../../shared/ui/IconButton/index";
import InfoPopover from "../../../shared/ui/InfoPopover/index";
import { LocaleRowView } from "./LocaleRowView";
import type { RunDrafting } from "./RunDraft.types";
import { useRunDraft } from "./useRunDraft";

import styles from "./styles.module.scss";

type TranslationsPanelProps = {
  headingId: string;
  document: DocumentAddress;
  read: Pick<
    UseQueryResult<DocumentTranslationState>,
    "data" | "isError" | "dataUpdatedAt" | "errorUpdatedAt" | "refetch"
  >;
  locales: readonly LocaleChoice[];
  source: LocaleCode;
  onClose: () => void;
};

function drawsATag(locale: Pick<LocaleState, "content" | "run" | "rows">): boolean {
  return localeRowOf(locale).kind === "behind" || (locale.rows?.unlinkedLists.length ?? 0) > 0;
}

type RowsProps = {
  document: DocumentAddress;
  state: DocumentTranslationState;
  source: LocaleCode;
  labelOf: (locale: LocaleCode) => string;
  plan: RunPlan;
  runCommandPending: boolean;
  drafting: RunDrafting;
  now: Date;
};

function Rows({
  document,
  state,
  source,
  labelOf,
  plan,
  runCommandPending,
  drafting,
  now,
}: RowsProps) {
  return (
    <ul className={styles.rows}>
      {state.locales.map((locale, index) => {
        const planned = plan.locales[index];
        if (!planned) return null;
        return (
          <LocaleRowView
            key={locale.locale}
            document={document}
            state={locale}
            tree={state.tree}
            excluded={state.excluded}
            source={source}
            labelOf={labelOf}
            planned={planned}
            documentRunLive={plan.live}
            runCommandPending={runCommandPending}
            drafting={drafting}
            now={now}
          />
        );
      })}
    </ul>
  );
}

function Body({
  read,
  plan,
  ...rows
}: Pick<TranslationsPanelProps, "read"> &
  Omit<RowsProps, "state" | "plan"> & { plan: RunPlan | null }) {
  if (read.isError) {
    return (
      <div className={styles.notice} role="alert">
        <p className={styles.noticeTitle}>Couldn’t load the translation status.</p>
        <p className={styles.noticeText}>
          Nothing was changed. Translating still works — only what each locale holds is unknown.
        </p>
        <button
          type="button"
          className={`${styles.action} ${hit.hitArea}`}
          onClick={() => {
            void read.refetch();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (!read.data || !plan) {
    return (
      <div className={styles.loading} aria-busy="true" aria-label="Loading translations">
        {[0, 1, 2].map((bar) => (
          <span key={bar} className={styles.bar} />
        ))}
      </div>
    );
  }
  if (read.data.locales.length === 0) {
    return (
      <div className={styles.notice}>
        <p className={styles.noticeTitle}>This collection has nothing to translate into.</p>
        <p className={styles.noticeText}>
          Only one locale is configured, or the original is the only one left. Add locales in
          Payload’s localization config to translate this document.
        </p>
      </div>
    );
  }
  return <Rows {...rows} state={read.data} plan={plan} />;
}

export function TranslationsPanel({
  headingId,
  document,
  read,
  locales,
  source,
  onClose,
}: TranslationsPanelProps) {
  const { collections, globals, abilities } = useTranslateKitConfig();
  const currentMinute = useCurrentMinute();
  const now = new Date(currentMinute ?? read.dataUpdatedAt);
  const labelOf = (code: LocaleCode) =>
    locales.find((choice) => choice.code === code)?.label ?? code;
  const drafting = useRunDraft(read.data);
  const plan = read.data ? runPlanOf({ state: read.data, abilities, draft: drafting.draft }) : null;
  const bar = barStateOf({ read, abilities, plan });
  const commands = useRunCommands(document, drafting.clear, bar, read);

  const hasTargets = read.isError || (read.data?.locales.length ?? 0) > 0;
  const facts =
    document.kind === "global" ? globals[document.global] : collections[document.collection];
  const auto = facts?.autoTranslate ?? null;
  const tagged = read.data?.locales.some(drawsATag) ?? false;

  return (
    <>
      <header className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          Translations
        </h2>
        {source !== "" && <span className={styles.from}>From {labelOf(source)}</span>}
        {tagged && (
          <span className={styles.tags}>
            Tags
            <InfoPopover label="What the tags mean" side="bottom" content={<TagLegend />} />
          </span>
        )}
        <IconButton icon="close" aria-label="Close panel" onClick={onClose} />
      </header>

      <RunBar
        state={bar}
        plan={plan}
        commands={commands}
        labelOf={labelOf}
        original={labelOf(source)}
        now={now}
      />

      <div className={styles.body}>
        <Body
          read={read}
          plan={plan}
          document={document}
          source={source}
          labelOf={labelOf}
          runCommandPending={commands.pending !== null}
          drafting={drafting}
          now={now}
        />
        {auto && read.data && (
          <p className={styles.auto}>
            Auto-translates into {auto.targets.map(labelOf).join(" · ")} when {labelOf(auto.source)}{" "}
            is published — and publishes those translations.
          </p>
        )}
      </div>

      {hasTargets && (
        <footer className={styles.foot}>
          <span className={styles.drafts}>Saved as drafts — publish with Payload’s Publish.</span>
        </footer>
      )}
    </>
  );
}
