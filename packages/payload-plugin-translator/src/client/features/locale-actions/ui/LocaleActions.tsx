"use client";

import { type LocaleRow, rebuildConsequences } from "../../../entities/translation/index.js";
import { Confirm } from "../../../shared/ui/Confirm/index.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";
import type { LocaleActionsState } from "./LocaleActions.types.js";
import { RowControls } from "./RowControls.js";

import styles from "./styles.module.scss";

type LocaleActionsProps = {
  localeLabel: string;
  sourceLabel: string;
  row: LocaleRow;
  startBlocked: boolean;
  actions: LocaleActionsState;
  open: boolean;
};

export function LocaleActions({
  localeLabel,
  sourceLabel,
  row,
  startBlocked,
  actions,
  open,
}: LocaleActionsProps) {
  const { commands } = actions;

  return (
    <div className={styles.actions}>
      {actions.askingRebuild && (
        <Confirm
          className={styles.confirm}
          warning={`Rebuild ${localeLabel} from ${sourceLabel}? ${rebuildConsequences(localeLabel)} The block order becomes ${sourceLabel}'s.`}
          confirm={`Rebuild ${localeLabel}`}
          confirmAriaLabel={`Confirm: rebuild ${localeLabel}`}
          backVariant="outlined-light"
          disabled={startBlocked || commands.pending}
          onBack={actions.settleRebuild}
          onConfirm={() => {
            actions.settleRebuild();
            commands.translate({ kind: "anew" });
          }}
        />
      )}
      {!actions.askingRebuild && !open && (
        <RowControls
          row={row}
          localeLabel={localeLabel}
          sourceLabel={sourceLabel}
          startBlocked={startBlocked}
          actions={actions}
        />
      )}
      <ErrorLine error={commands.error} className={styles.error} />
    </div>
  );
}
