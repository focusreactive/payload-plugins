import type { VeNewRow, VeRowsField } from "../../shared/protocol.js";

import { rowsFieldAddressOf } from "../../shared/rowOperation.js";

export type RowToRender = VeRowsField & VeNewRow;

export type RenderRow<Rendered> = (row: RowToRender) => Promise<Rendered | null | undefined>;

export type ShowRendered<Rendered> = (
  into: HTMLElement,
  rendered: Rendered,
  shown: () => void
) => () => void;

export interface RowRenderer {
  prefetch(row: RowToRender): void;
  fill(into: HTMLElement, row: RowToRender): void;
  release(from: HTMLElement): void;
}

export const RENDERED_ROW_KEPT_MS = 5 * 60 * 1000;

type Kept<Rendered> = { rendered: Promise<Rendered | null>; until: number };

const keyOf = ({ blockType, locale, templateId, ...field }: RowToRender): string =>
  JSON.stringify([
    rowsFieldAddressOf(field),
    locale ?? null,
    blockType ?? null,
    templateId ?? null,
  ]);

export const rowToRenderOf = ({
  blockType,
  collectionSlug,
  docId,
  key,
  kind,
  locale,
  path,
  templateId,
}: RowToRender): RowToRender => ({
  collectionSlug,
  kind,
  path,
  ...(docId !== undefined && { docId }),
  ...(key !== undefined && { key }),
  ...(locale !== undefined && { locale }),
  ...(blockType !== undefined && { blockType }),
  ...(templateId !== undefined && { templateId }),
});

export const inTheLocaleOf = (
  renderer: RowRenderer | null,
  localeOf: () => string | undefined
): RowRenderer | null => {
  if (!renderer) return null;
  const localized = (row: RowToRender): RowToRender => {
    const locale = localeOf();
    return locale === undefined ? row : { ...row, locale };
  };
  return {
    fill: (into, row) => renderer.fill(into, localized(row)),
    prefetch: (row) => renderer.prefetch(localized(row)),
    release: (from) => renderer.release(from),
  };
};

export function createRowRenderer<Rendered>(
  render: RenderRow<Rendered>,
  show: ShowRendered<Rendered>,
  now: () => number = Date.now
): RowRenderer {
  const kept = new Map<string, Kept<Rendered>>();
  const shown = new Map<HTMLElement, () => void>();
  const waiting = new Set<HTMLElement>();

  const renderedOf = (asked: RowToRender): Promise<Rendered | null> => {
    const row = rowToRenderOf(asked);
    const key = keyOf(row);
    const known = kept.get(key);
    if (known && now() < known.until) return known.rendered;
    const rendered = (async () => {
      try {
        return (await render(row)) ?? null;
      } catch {
        return null;
      }
    })();
    kept.set(key, { rendered, until: now() + RENDERED_ROW_KEPT_MS });
    void (async () => {
      if ((await rendered) === null) kept.delete(key);
    })();
    return rendered;
  };

  const fillWhenRendered = async (into: HTMLElement, row: RowToRender) => {
    const rendered = await renderedOf(row);
    if (!waiting.has(into) || rendered === null) {
      waiting.delete(into);
      return;
    }
    const holder = document.createElement("div");
    holder.style.display = "contents";
    const handOver = () => {
      if (!waiting.delete(into)) return;
      into.removeAttribute("style");
      into.replaceChildren(holder);
    };
    shown.set(into, show(holder, rendered, handOver));
  };

  return {
    fill(into, row) {
      waiting.add(into);
      void fillWhenRendered(into, row);
    },
    prefetch(row) {
      void renderedOf(row);
    },
    release(from) {
      waiting.delete(from);
      shown.get(from)?.();
      shown.delete(from);
    },
  };
}
