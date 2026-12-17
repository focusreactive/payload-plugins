"use client";

import { useId } from "react";

import { useCollectionRuns } from "../../../entities/translation/index";
import { TranslateGlyph } from "../../../shared/ui/TranslateButton/index";
import { RunMarks } from "./RunMarks";

import runStatus from "./runStatus.module.scss";

export function PanelRuns({ collection }: { collection: string }) {
  const labelId = useId();
  const { data } = useCollectionRuns(collection, { polls: false });

  if (!data || data.queued + data.translating + data.failed === 0) return null;

  return (
    <div className={runStatus.box} role="group" aria-labelledby={labelId}>
      <TranslateGlyph />
      <span id={labelId} className={runStatus.label}>
        In this collection
      </span>
      <RunMarks runs={data} />
    </div>
  );
}
