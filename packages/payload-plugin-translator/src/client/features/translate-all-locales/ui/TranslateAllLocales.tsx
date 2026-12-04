"use client";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  documentEnqueue,
  useQueueDocumentTranslation,
} from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import Button from "../../../shared/ui/Button/index.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";

import styles from "./styles.module.scss";

type TranslateAllLocalesProps = {
  document: DocumentAddress;
  /** Every target locale; one written by hand is overwritten too. */
  targets: readonly LocaleCode[];
  startBlocked: boolean;
};

/** Translates the whole document into every target locale at once. */
export function TranslateAllLocales({ document, targets, startBlocked }: TranslateAllLocalesProps) {
  const { abilities } = useTranslateKitConfig();
  const queue = useQueueDocumentTranslation();
  const { error, run } = useActionError();

  if (!abilities.translate) return null;

  return (
    <div className={styles.all}>
      <ErrorLine error={error} className={styles.error} />
      <Button
        type="button"
        $variant="outlined"
        title={`Translates the whole document into ${targets.join(", ")}`}
        disabled={startBlocked || queue.isPending || targets.length === 0}
        onClick={() =>
          run(() =>
            queue.mutateAsync(documentEnqueue({ document, targets, scope: { kind: "whole" } }))
          )
        }
      >
        Translate all
      </Button>
    </div>
  );
}
