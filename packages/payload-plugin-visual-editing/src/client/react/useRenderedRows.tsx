"use client";

import type { ReactNode } from "react";

import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { RenderRow, RowRenderer } from "../rows/rowRenderer.js";

import { createRowRenderer } from "../rows/rowRenderer.js";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect.js";

type ShownRow = { id: number; into: HTMLElement; rendered: ReactNode; shown: () => void };

function Shown({ children, onShown }: { children: ReactNode; onShown: () => void }) {
  useIsomorphicLayoutEffect(() => {
    onShown();
  }, [onShown]);
  return children;
}

export type RenderedRows = { rowRenderer: RowRenderer | null; portals: ReactNode };

export function useRenderedRows(renderRow: RenderRow<ReactNode> | undefined): RenderedRows {
  const [shown, setShown] = useState<readonly ShownRow[]>([]);
  const latestRenderRow = useRef(renderRow);
  const hasRenderRow = renderRow !== undefined;

  useIsomorphicLayoutEffect(() => {
    latestRenderRow.current = renderRow;
  });

  const rowRenderer = useMemo(() => {
    if (!hasRenderRow) return null;
    let shownRows = 0;
    return createRowRenderer<ReactNode>(
      async (row) => (await latestRenderRow.current?.(row)) ?? null,
      (into, rendered, shown) => {
        shownRows += 1;
        const id = shownRows;
        setShown((rows) => [...rows, { id, into, rendered, shown }]);
        return () => setShown((rows) => rows.filter((row) => row.id !== id));
      }
    );
  }, [hasRenderRow]);

  const portals = shown.map(({ id, into, rendered, shown: onShown }) =>
    createPortal(<Shown onShown={onShown}>{rendered}</Shown>, into, String(id))
  );

  return { portals, rowRenderer };
}
