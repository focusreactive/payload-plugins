"use client";

import { useState } from "react";

import {
  FieldTree,
  allAddresses,
  filterTree,
  rowScopeText,
} from "../../../entities/translation/index.js";
import type { PickingFields } from "./TranslateFields.types.js";
import { useFieldPick } from "./useFieldPick.js";

import styles from "./styles.module.scss";

export function PickFields(props: PickingFields) {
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
      <p className={styles.count}>
        {rowScopeText({ fields: pick.picked.length, total })}
        {pick.unanswered && " · choose what to do with the lists without links"}
      </p>
    </div>
  );
}
