"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState";
import { type CollectionRuns, useCollectionRuns } from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import type { CollectionWords } from "../model/CollectionWords.types";
import { CancelQueued } from "./CancelQueued";
import { LiveReadFailed } from "./LiveReadFailed";
import { RetryFailed } from "./RetryFailed";
import { RunMarks } from "./RunMarks";
import { useRetryFailed } from "./useRetryFailed";

import runStatus from "./runStatus.module.scss";
type RunStatusStripProps = {
  collection: string;
  words: CollectionWords;
  list: Pick<UseQueryResult<ListTranslationState>, "data" | "isPending" | "isError">;
  children: ReactNode;
};

function isMarked({ queued, translating, failed }: CollectionRuns): boolean {
  return queued + translating + failed > 0;
}

export function RunStatusStrip({ collection, words, list, children }: RunStatusStripProps) {
  const { abilities } = useTranslateKitConfig();
  const live = useCollectionRuns(collection);
  const retry = useRetryFailed(collection);
  const marks = live.data && isMarked(live.data) ? live.data : null;

  return (
    <div className={runStatus.strip}>
      <div
        className={marks ? runStatus.box : runStatus.bare}
        role={marks ? "group" : undefined}
        aria-label={marks ? "Translations in this collection" : undefined}
      >
        {marks && (
          <>
            <RunMarks runs={marks} />
            <span className={runStatus.rule} aria-hidden="true" />
          </>
        )}
        {abilities.cancel && (
          <CancelQueued collection={collection} words={words} list={list} live={live} />
        )}
        {marks && marks.failed > 0 && (
          <RetryFailed failed={marks.failed} busy={retry.busy} onRetry={retry.send} />
        )}
        {children}
      </div>
      {live.isError && (
        <LiveReadFailed
          onRetry={() => {
            void live.refetch();
          }}
        />
      )}
    </div>
  );
}
