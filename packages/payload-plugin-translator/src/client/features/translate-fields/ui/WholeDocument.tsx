"use client";

import { FieldTree, allAddresses } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import Button from "../../../shared/ui/Button/index.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";
import type { WholeDocumentFields } from "./TranslateFields.types.js";
import { useTranslate } from "./useTranslate.js";

import styles from "./styles.module.scss";

const REQUIRED_REASON =
  "Payload will not save a locale with its required fields left empty, so a first translation cannot be partial.";

export function WholeDocument(props: WholeDocumentFields) {
  const { abilities } = useTranslateKitConfig();
  const { translate, error, pending } = useTranslate(props);
  const total = allAddresses(props.tree).length;

  return (
    <div className={styles.fields}>
      <p className={styles.whole}>
        The whole document, {total} fields
        <InfoPopover label={REQUIRED_REASON} content={REQUIRED_REASON} />
      </p>
      <FieldTree
        mode="whole"
        tree={props.tree}
        excluded={props.excluded}
        localeLabel={props.localeLabel}
        sourceLabel={props.sourceLabel}
      />
      {abilities.translate && (
        <div className={styles.footer}>
          <span className={styles.count} />
          <Button
            type="button"
            $variant="filled"
            aria-label={`Translate all ${total} fields into ${props.localeLabel}`}
            disabled={props.startBlocked || pending}
            onClick={() => translate({ kind: "whole" })}
          >
            Translate all {total}
          </Button>
        </div>
      )}
      <ErrorLine error={error} />
    </div>
  );
}
