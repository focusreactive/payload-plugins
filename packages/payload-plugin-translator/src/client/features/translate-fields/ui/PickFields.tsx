"use client";

import { useState } from "react";

import { FieldTree, allAddresses, filterTree } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";
import type { PickingFields } from "./TranslateFields.types.js";
import { FooterAction } from "./FooterAction.js";
import { StickyFooter } from "./StickyFooter.js";
import { useFieldPick } from "./useFieldPick.js";
import { useTranslate } from "./useTranslate.js";

import styles from "./styles.module.scss";

export function PickFields(props: PickingFields) {
  const { abilities } = useTranslateKitConfig();
  const { translate, error, pending } = useTranslate(props);
  const pick = useFieldPick(props);
  const [query, setQuery] = useState("");
  const total = allAddresses(props.tree).length;

  return (
    <div className={styles.fields}>
      <input
        type="text"
        className={styles.filter}
        placeholder="Filter fields"
        aria-label={`Filter ${props.localeLabel} fields`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <FieldTree
        mode="pick"
        tree={filterTree(props.tree, query)}
        excluded={props.excluded}
        localeLabel={props.localeLabel}
        sourceLabel={props.sourceLabel}
        picking={pick.picking}
      />
      <StickyFooter>
        <span className={styles.count}>
          {pick.picked.length} of {total} fields
          {pick.unanswered && " · choose what to do with the lists without links"}
        </span>
        {abilities.translate ? (
          <FooterAction
            menu={props.menu}
            label={`Translate ${pick.picked.length} fields into ${props.localeLabel}`}
            disabled={props.startBlocked || pending || pick.picked.length === 0 || pick.unanswered}
            onClick={() =>
              translate({ kind: "leaves", addresses: pick.picked, answers: pick.answersToSend })
            }
          >
            Translate · {pick.picked.length}
          </FooterAction>
        ) : (
          props.menu
        )}
      </StickyFooter>
      <ErrorLine error={error} />
    </div>
  );
}
