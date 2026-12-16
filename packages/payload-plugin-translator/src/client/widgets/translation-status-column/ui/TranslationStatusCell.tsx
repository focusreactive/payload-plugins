"use client";

import { useListDrawerContext } from "@payloadcms/ui";
import type { DefaultCellComponentProps } from "payload";
import { type ReactElement, useMemo } from "react";

import { useSelectedIds } from "../../../entities/bulk-selection/index";
import {
  type ListChip,
  listChipOf,
  useListTranslationState,
} from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import { FailedIcon } from "../../../shared/lib/assets/icons/FailedIcon";
import { QueuedIcon } from "../../../shared/lib/assets/icons/QueuedIcon";
import { TranslatingIcon } from "../../../shared/lib/assets/icons/TranslatingIcon";
import { useListView } from "../../../shared/lib/payload/hooks/useListView";
import { timeAgo } from "../../../shared/lib/time/timeAgo";

import { SelectedMark } from "./SelectedMark";
import styles from "./styles.module.scss";

type ChipLook = { className: string; Mark: (() => ReactElement) | null; says: string };

function lookOf(chip: ListChip, now: Date): ChipLook {
  switch (chip.kind) {
    case "translated":
      return {
        className: styles.translated,
        Mark: null,
        says: chip.translatedAt ? `translated ${timeAgo(chip.translatedAt, now)}` : "translated",
      };
    case "not-translated":
      return { className: styles.notTranslated, Mark: null, says: "not translated" };
    case "translating":
      return { className: styles.translating, Mark: TranslatingIcon, says: "translating now" };
    case "queued":
      return { className: styles.queued, Mark: QueuedIcon, says: "queued" };
    case "failed":
      return {
        className: styles.failed,
        Mark: FailedIcon,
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

  const id = String(rowData.id);
  const document = read.data?.docs.find((doc) => doc.id === id);
  const selected = !isInDrawer && selectedIds?.has(id) === true;
  if (!document && !selected) return null;

  const now = new Date();
  return (
    <div className={styles.cell}>
      {selected && <SelectedMark />}
      {document && (
        <ul className={styles.chips} aria-label="Translations">
          {document.locales.map((state) => {
            const chip = listChipOf(state);
            const { className, Mark, says } = lookOf(chip, now);
            return (
              <li
                key={chip.locale}
                className={`${styles.chip} ${className}`}
                title={`${chip.locale} — ${says}`}
              >
                {Mark && (
                  <span className={styles.mark} aria-hidden="true">
                    <Mark />
                  </span>
                )}
                {chip.locale}
                <span className={styles.hidden}>: {says}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
