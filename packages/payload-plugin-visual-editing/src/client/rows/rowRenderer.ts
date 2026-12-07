import type { VeNewRow, VeRowsField } from "../../shared/protocol.js";

import { rowsFieldAddressOf } from "../../shared/rowOperation.js";
import { FORESEEN_MOVE_MS } from "./foreseenRows.js";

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

const LEAST_GROWTH_PX = 0.5;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const STAYS_AS_IT_IS = () => undefined;

const allowsMotionIn = (element: HTMLElement): boolean =>
  element.ownerDocument.defaultView?.matchMedia?.(REDUCED_MOTION).matches !== true;

const growFrom = (element: HTMLElement, from: number): (() => void) => {
  const to = element.getBoundingClientRect().height;
  if (Math.abs(to - from) <= LEAST_GROWTH_PX || !allowsMotionIn(element)) return STAYS_AS_IT_IS;
  Object.assign(element.style, { height: `${from}px`, overflow: "hidden" });
  let ended: ReturnType<typeof setTimeout> | null = null;
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      Object.assign(element.style, {
        height: `${to}px`,
        transition: `height ${FORESEEN_MOVE_MS}ms ease`,
      });
      ended = setTimeout(() => element.removeAttribute("style"), FORESEEN_MOVE_MS);
    });
  });
  return () => {
    cancelAnimationFrame(frame);
    if (ended !== null) clearTimeout(ended);
    element.removeAttribute("style");
  };
};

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
  const growths = new Map<HTMLElement, () => void>();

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
      const placeholderHeight = into.getBoundingClientRect().height;
      into.removeAttribute("style");
      into.replaceChildren(holder);
      growths.set(into, growFrom(into, placeholderHeight));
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
      growths.get(from)?.();
      growths.delete(from);
      shown.get(from)?.();
      shown.delete(from);
    },
  };
}
