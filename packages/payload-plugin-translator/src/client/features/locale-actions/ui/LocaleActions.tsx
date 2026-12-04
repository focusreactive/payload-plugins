"use client";

import { useState } from "react";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  type LocaleRow,
  anewConsequences,
} from "../../../entities/translation/index.js";
import { Confirm } from "../../../shared/ui/Confirm/index.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";
import { RowControls } from "./RowControls.js";
import { useLocaleCommands } from "./useLocaleCommands.js";

import styles from "./styles.module.scss";

type LocaleActionsProps = {
  document: DocumentAddress;
  locale: LocaleCode;
  localeLabel: string;
  row: LocaleRow;
  startBlocked: boolean;
};

export function LocaleActions({
  document,
  locale,
  localeLabel,
  row,
  startBlocked,
}: LocaleActionsProps) {
  const commands = useLocaleCommands(document, locale);
  const [confirmingAnew, setConfirmingAnew] = useState(false);
  const startDisabled = startBlocked || commands.pending;

  return (
    <div className={styles.actions}>
      {confirmingAnew ? (
        <Confirm
          className={styles.confirm}
          warning={`The whole ${localeLabel} version is translated again from the original: ${anewConsequences(localeLabel)}`}
          confirm="Translate anew"
          confirmAriaLabel={`Confirm: translate ${localeLabel} anew`}
          backVariant="outlined-light"
          disabled={startDisabled}
          onBack={() => setConfirmingAnew(false)}
          onConfirm={() => {
            setConfirmingAnew(false);
            commands.translate({ kind: "anew" });
          }}
        />
      ) : (
        <div className={styles.buttons}>
          <RowControls
            row={row}
            localeLabel={localeLabel}
            startDisabled={startDisabled}
            commands={commands}
            onAskAnew={() => setConfirmingAnew(true)}
          />
        </div>
      )}
      <ErrorLine error={commands.error} className={styles.error} />
    </div>
  );
}
