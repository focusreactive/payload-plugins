"use client";

import { useForm, useFormFields } from "@payloadcms/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  blockTypeOf,
  keepFirstRows,
  openRowsOf,
  openRowsSignature,
  rowPathsOf,
  rowsOf,
  withRowCollapsed,
} from "../lib/formRows.js";
import type { OpenRows, RowState } from "../lib/formRows.js";
import type { ResolveRowChainArgs, RowLevel } from "../lib/resolveRowChain.js";
import type { ResolveRowChain } from "./useRowChainResolver.js";
import { refreshDetachedEditors } from "../lib/staleEditors.js";
import { useLatest } from "./useLatest.js";

export type PanelStack = {
  readonly levels: RowLevel[];
  readonly openRow: (rowPath: string) => boolean;
  readonly keepPanels: (keep: number) => void;
  readonly closeAll: () => void;
};

const ROW_PATHS_SEPARATOR = "|";

export const usePanelStack = ({
  resolve,
  onRowOpened,
}: {
  resolve: ResolveRowChain;
  onRowOpened: (rowId: string) => void;
}): PanelStack => {
  const [open, setOpen] = useState<OpenRows | null>(null);
  const { dispatchFields, getFields } = useForm();
  const openRowPaths = useFormFields(([fields]) =>
    open ? rowPathsOf(fields, open).join(ROW_PATHS_SEPARATOR) : ""
  );
  const deepestRowPath = openRowPaths.split(ROW_PATHS_SEPARATOR).at(-1) || undefined;
  const signature = useFormFields(([fields]) => openRowsSignature(fields, deepestRowPath));

  const levels = useMemo(() => {
    if (!open || !deepestRowPath || signature === undefined) {
      return [];
    }
    const rowPaths = openRowPaths.split(ROW_PATHS_SEPARATOR);
    const blockTypeOfOpenRow: ResolveRowChainArgs["getBlockType"] = (row) =>
      open[rowPaths.indexOf(row.rowPath)]?.blockType ?? blockTypeOf(getFields(), row);
    return resolve(deepestRowPath, blockTypeOfOpenRow).levels.slice(0, rowPaths.length);
  }, [deepestRowPath, getFields, open, openRowPaths, resolve, signature]);
  const levelsRef = useLatest(levels);

  useEffect(() => {
    const rowsLeftUnderOpenPanels = open !== null && levels.length < open.length;
    if (rowsLeftUnderOpenPanels) {
      setOpen(keepFirstRows(open, levels.length));
    }
  }, [levels, open]);

  const keepPanels = useCallback(
    (keep: number) => {
      const firstClosed = levelsRef.current[keep];
      if (!firstClosed) {
        return;
      }
      refreshDetachedEditors({ dispatchFields, getFields, rowPath: firstClosed.rowPath });
      setOpen((previous) => (previous ? keepFirstRows(previous, keep) : null));
    },
    [dispatchFields, getFields, levelsRef]
  );

  const collapseInlineRow = useCallback(
    (fieldPath: string, rowId: string) => {
      const rows = rowsOf(getFields(), fieldPath) ?? [];
      dispatchFields({
        type: "SET_ROW_COLLAPSED",
        path: fieldPath,
        updatedRows: withRowCollapsed(rows, rowId),
      } as Parameters<typeof dispatchFields>[0]);
    },
    [dispatchFields, getFields]
  );

  const openRow = useCallback(
    (rowPath: string): boolean => {
      const chain = resolve(rowPath);
      if (!chain.complete) {
        return false;
      }
      const fields = getFields();
      const rows = chain.levels.flatMap((level): RowState[] => {
        const row = rowsOf(fields, level.fieldPath)?.[level.rowIndex];
        return row?.id ? [row] : [];
      });
      if (rows.length < chain.levels.length) {
        return false;
      }
      for (const [index, level] of chain.levels.entries()) {
        const row = rows[index];
        if (!row?.id) {
          continue;
        }
        onRowOpened(row.id);
        if (!row.collapsed) {
          collapseInlineRow(level.fieldPath, row.id);
        }
      }
      setOpen(openRowsOf(chain.levels, rows));
      return true;
    },
    [collapseInlineRow, getFields, onRowOpened, resolve]
  );

  const closeAll = useCallback(() => setOpen(null), []);

  return { levels, openRow, keepPanels, closeAll };
};
