"use client";

import { useListDrawerContext } from "@payloadcms/ui";
import type { DefaultCellComponentProps } from "payload";
import { useMemo } from "react";

import { useSelectedIds } from "../../../entities/bulk-selection/index";
import {
  type ListChip,
  listChipOf,
  useListTranslationState,
} from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import { useListView } from "../../../shared/lib/payload/hooks/useListView";
import { timeAgo } from "../../../shared/lib/time/timeAgo";
import { useCurrentMinute } from "../../../shared/lib/time/useCurrentMinute";
import { Hint } from "../../../shared/ui/Hint/index";
import RunMark, { type RunKind } from "../../../shared/ui/RunMark/index";

import { SelectedMark } from "./SelectedMark";
import styles from "./styles.module.scss";

type ChipLook = {
  className: string;
  mark: RunKind | null;
  says: string;
};

function lookOf(chip: ListChip, now: Date | null): ChipLook {
  switch (chip.kind) {
    case "translated":
      return {
        className: styles.translated,
        mark: null,
        says:
          chip.translatedAt && now ? `translated ${timeAgo(chip.translatedAt, now)}` : "translated",
      };
    case "not-translated":
      return { className: styles.notTranslated, mark: null, says: "not translated" };
    case "translating":
      return { className: styles.translating, mark: chip.kind, says: "translating now" };
    case "queued":
      return { className: styles.queued, mark: chip.kind, says: "queued" };
    case "failed":
      return {
        className: styles.failed,
        mark: chip.kind,
        says: `the run failed: ${chip.message}`,
      };
  }
}

/**
 * Every cell on the page asks for the same ids, so the cells share one read; each finds its own row
 * in the answer. A row the answer does not hold shows nothing.
 */
export default function TranslationStatusCell({ rowData }: DefaultCellComponentProps) {
  const { collection, rows } = useListView();
  const { abilities } = useTranslateKitConfig();
  const ids = useMemo(
    () => (abilities.listState ? rows.map(({ id }) => id) : []),
    [rows, abilities.listState]
  );
  const read = useListTranslationState({ collection, ids });
  const { isInDrawer } = useListDrawerContext();
  const selectedIds = useSelectedIds(collection);
  const currentMinute = useCurrentMinute();

  const id = String(rowData.id);
  const document = read.data?.docs.find((doc) => doc.id === id);
  const selected = !isInDrawer && selectedIds?.has(id) === true;
  if (!document && !selected) return null;

  const now = currentMinute === null ? null : new Date(currentMinute);
  return (
    <div className={styles.cell}>
      {selected && <SelectedMark />}
      {document && (
        <ul className={styles.chips} aria-label="Translations">
          {document.locales.map((state) => {
            const chip = listChipOf(state);
            const { className, mark, says } = lookOf(chip, now);
            return (
              <li key={chip.locale} className={`${styles.chip} ${className}`}>
                <Hint text={`${chip.locale} — ${says}`}>
                  {mark && <RunMark kind={mark} />}
                  {chip.locale}
                  <span className={styles.hidden}>: {says}</span>
                </Hint>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
