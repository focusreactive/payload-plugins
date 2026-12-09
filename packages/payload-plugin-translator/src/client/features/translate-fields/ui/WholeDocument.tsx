"use client";

import { FieldTree, allAddresses } from "../../../entities/translation/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";
import type { WholeDocumentFields } from "./TranslateFields.types.js";

import styles from "./styles.module.scss";

const REQUIRED_REASON =
  "A first translation covers every field — required fields can't stay empty.";

export function WholeDocument(props: WholeDocumentFields) {
  const total = allAddresses(props.tree).length;

  return (
    <div className={styles.fields}>
      <p className={styles.whole}>
        The whole document, {total} fields
        <InfoPopover label="Why every field is translated" content={REQUIRED_REASON} />
      </p>
      <FieldTree
        mode="whole"
        tree={props.tree}
        excluded={props.excluded}
        localeLabel={props.localeLabel}
        sourceLabel={props.sourceLabel}
      />
    </div>
  );
}
