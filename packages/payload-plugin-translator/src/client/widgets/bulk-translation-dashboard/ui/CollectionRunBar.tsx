"use client";

import { useState } from "react";

import { BATCH_REBUILD_ITEM } from "../../../entities/translation/index.js";
import { BarLine } from "../../../features/run-bar/index.js";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";
import { SplitButton } from "../../../shared/ui/SplitButton/index.js";
import { TranslateButton } from "../../../shared/ui/TranslateButton/index.js";

import type { CollectionRunBarProps } from "./CollectionRunBar.types.js";

import styles from "./styles.module.scss";

export function CollectionRunBar({
  line,
  notes,
  pairs,
  reason,
  pending,
  error,
  rebuild,
  onTranslate,
  onRebuild,
}: CollectionRunBarProps) {
  const [asking, setAsking] = useState(false);
  return (
    <div className={styles.runBar}>
      <BarLine
        text={error?.message ?? line}
        tone={error ? "alert" : "status"}
        aside={<InfoPopover label="How a translation works" side="bottom" content={notes} />}
      />
      <SplitButton
        main={
          <TranslateButton
            size="md"
            $variant="filled"
            reason={reason}
            busy={pending}
            onClick={onTranslate}
          >
            {`Translate · ${pairs}`}
          </TranslateButton>
        }
        menu={{
          label: "More ways to translate",
          disabled: pending,
          items: [{ label: BATCH_REBUILD_ITEM, reason, onSelect: () => setAsking(true) }],
        }}
      />
      {asking && (
        <ConfirmDialog
          question={rebuild.question}
          consequence={rebuild.consequence}
          confirmLabel={rebuild.confirm}
          confirmReason={reason}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            onRebuild();
          }}
        />
      )}
    </div>
  );
}
