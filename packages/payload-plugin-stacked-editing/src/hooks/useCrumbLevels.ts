"use client";

import { useDocumentTitle, useForm } from "@payloadcms/ui";
import { useCallback } from "react";

import type { CrumbLevel } from "../lib/breadcrumbs";
import { rowCountOf } from "../lib/formRows";
import { blockLabelOf, fieldLabelOf, rowLabelOf, type Translate } from "../lib/labels";
import type { RowLevel } from "../lib/resolveRowChain";
import { useDocumentEntity } from "./useRowChainResolver";

export const useCrumbLevels = (
  levels: readonly RowLevel[],
  translate: Translate
): { crumbLevels: CrumbLevel[]; documentTitle: string } => {
  "use no memo";
  const { getFields } = useForm();
  const { title } = useDocumentTitle();
  const entity = useDocumentEntity();
  const getValue = useCallback((path: string) => getFields()[path]?.value, [getFields]);
  const getRowCount = useCallback((path: string) => rowCountOf(getFields(), path), [getFields]);

  const crumbLevels = levels.map((level): CrumbLevel => {
    const row = rowLabelOf(level, translate, getValue, getRowCount);
    const rowHint = blockLabelOf(level, translate);
    return {
      fieldLabel: fieldLabelOf(level, translate),
      rowLabel: row.title ?? row.label,
      rowPath: level.rowPath,
      ...(rowHint ? { rowHint } : {}),
    };
  });
  const entityLabel = (entity as { labels?: { singular?: unknown } } | null)?.labels?.singular;
  const documentTitle = title || translate(entityLabel) || "Document";

  return { crumbLevels, documentTitle };
};
