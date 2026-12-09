import type { VeDocument } from "../../shared/protocol.js";
import type { FieldMatch, FieldTracker } from "../overlay/fieldTracker.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "../../shared/fieldKey.js";
import { DATA_VE_ROW_ATTR, DATA_VE_ROWS_ATTR, VE_ROW_ATTRS } from "../../shared/protocol.js";
import { rowAddressOf, rowsFieldAddressOf } from "../../shared/rowOperation.js";
import { documentAddressOf, veDocumentOf } from "../../shared/veDocument.js";
import { DATA_VE_LAYER_ATTR } from "../overlay/constants.js";
import { readMarkedRow, readMarkedRows } from "../visualEditingRow.js";

export type PageRow = VeDocument & {
  path: string;
  key?: string;
  rowId: string;
  root: HTMLElement;
};

export type PageRows = VeDocument & {
  path: string;
  key?: string;
  root: HTMLElement;
};

export interface RowTargets {
  chainAt(element: Element): readonly PageRow[];
  rowsAround(element: Element): PageRows | null;
  holdsRowIn(element: Element): boolean;
  rowsOfTheFieldOf(row: PageRow): PageRow[];
  rowAt(address: string): PageRow | null;
  rowsOf(fieldAddress: string): readonly PageRow[];
  onChange(listener: () => void): () => void;
  dispose(): void;
}

type RowOfAMarker = VeDocument & { path: string; rowId: string; key?: string };

type MarkedText = { textNode: Text; documentAddress: string; rowAddresses: readonly string[] };

type RowWithMarkers = { row: RowOfAMarker; textNodes: Text[] };

type FoundRows = {
  byRoot: ReadonlyMap<HTMLElement, readonly PageRow[]>;
  byAddress: ReadonlyMap<string, PageRow>;
};

const isMarkedByThePage = (element: Element): boolean =>
  element.hasAttribute(DATA_VE_ROW_ATTR) || element.hasAttribute(DATA_VE_ROWS_ATTR);

const MARKED_ROWS = `[${DATA_VE_ROW_ATTR}]`;

const MARKED_FIELD_OF_ROWS = `[${DATA_VE_ROWS_ATTR}]`;

const segmentsOf = (path: string): string[] => path.split(FIELD_PATH_SEPARATOR);

const depthOf = ({ path }: PageRow): number => segmentsOf(path).length;

const addressOf = (row: RowOfAMarker): string => rowAddressOf(row, row.rowId);

const keyOfRows = ({ key, richText }: FieldMatch): string | undefined => richText?.fieldKey ?? key;

const rowsOfMarker = (match: FieldMatch): RowOfAMarker[] => {
  const key = keyOfRows(match);
  if (key === undefined || match.locale !== undefined) return [];
  const pathSegments = segmentsOf(match.path);
  const keySegments = segmentsOf(key);
  if (pathSegments.length !== keySegments.length) return [];
  return pathSegments.flatMap((segment, position) => {
    const rowId = keySegments[position];
    if (position === 0 || !isRowIndex(segment) || rowId === undefined) return [];
    return [
      {
        ...veDocumentOf(match),
        key: pathOf(keySegments.slice(0, position)),
        path: pathOf(pathSegments.slice(0, position)),
        rowId,
      },
    ];
  });
};

const SHOWN_WITHOUT_TEXT = "img, picture, svg, video, audio, canvas, iframe, object, embed";

const NEVER_SHOWN: ReadonlySet<string> = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"]);

const hasContent = (node: ChildNode): boolean => {
  if (node instanceof Text) return node.data.trim() !== "";
  if (!(node instanceof Element) || NEVER_SHOWN.has(node.tagName)) return false;
  return (
    (node.textContent ?? "").trim() !== "" ||
    node.matches(SHOWN_WITHOUT_TEXT) ||
    node.querySelector(SHOWN_WITHOUT_TEXT) !== null
  );
};

const holdsContentBeside = (parent: Element, child: Element): boolean =>
  [...parent.childNodes].some((node) => node !== child && hasContent(node));

const elementHolding = (nodes: readonly Text[]): HTMLElement | null => {
  let holder = nodes[0]?.parentElement ?? null;
  while (holder && !nodes.every((node) => holder?.contains(node))) holder = holder.parentElement;
  return holder;
};

export function createRowTargets(main: HTMLElement, tracker: FieldTracker): RowTargets {
  const matches = new Set<FieldMatch>();
  const listeners = new Set<() => void>();
  let found: FoundRows | null = null;
  let isChangeTold = true;

  const tellTheChange = () => {
    isChangeTold = true;
    for (const listener of listeners) listener();
  };

  const forgetFoundRows = () => {
    found = null;
    if (!isChangeTold) return;
    isChangeTold = false;
    queueMicrotask(tellTheChange);
  };

  const forgetTextsThatLeft = () => {
    for (const match of matches) {
      if (!main.contains(match.textNode)) matches.delete(match);
    }
    forgetFoundRows();
  };

  const stopTracking = tracker.subscribe({
    onContentRemoved: forgetTextsThatLeft,
    onFields(_root, added) {
      for (const match of added) matches.add(match);
      forgetFoundRows();
    },
    onNodesReleased(released) {
      for (const match of released) matches.delete(match);
      forgetFoundRows();
    },
  });

  const remarks = new MutationObserver(forgetFoundRows);
  remarks.observe(main, { attributeFilter: [...VE_ROW_ATTRS], subtree: true });

  const rowsMarkedByThePage = (): PageRow[] =>
    [...main.querySelectorAll<HTMLElement>(MARKED_ROWS)].flatMap((root) => {
      if (root.closest(`[${DATA_VE_LAYER_ATTR}]`)) return [];
      const marked = readMarkedRow(root);
      if (!marked || marked.readInLocale !== undefined) return [];
      const { readInLocale: _readInLocale, ...row } = marked;
      return [{ ...row, root }];
    });

  const markedTexts = (): MarkedText[] =>
    [...matches].flatMap((match) =>
      main.contains(match.textNode)
        ? [
            {
              documentAddress: documentAddressOf(match),
              rowAddresses: rowsOfMarker(match).map(addressOf),
              textNode: match.textNode,
            },
          ]
        : []
    );

  const rowsWithMarkers = (): Map<string, RowWithMarkers> => {
    const rows = new Map<string, RowWithMarkers>();
    for (const match of matches) {
      if (!main.contains(match.textNode)) continue;
      for (const row of rowsOfMarker(match)) {
        const address = addressOf(row);
        const known = rows.get(address) ?? { row, textNodes: [] };
        known.textNodes.push(match.textNode);
        rows.set(address, known);
      }
    }
    return rows;
  };

  const find = (): FoundRows => {
    const marked = rowsMarkedByThePage();
    const markedAddresses = new Set(marked.map(addressOf));
    const texts = markedTexts();

    const holdsAnotherRow = (element: Element, row: RowOfAMarker): boolean => {
      const address = addressOf(row);
      const documentAddress = documentAddressOf(row);
      const fieldAddress = rowsFieldAddressOf(row);
      return (
        texts.some(
          (text) =>
            text.documentAddress === documentAddress &&
            !text.rowAddresses.includes(address) &&
            element.contains(text.textNode)
        ) ||
        marked.some(
          (other) =>
            rowsFieldAddressOf(other) === fieldAddress &&
            addressOf(other) !== address &&
            element.contains(other.root)
        )
      );
    };

    const addsMarkedContent = (parent: Element, holder: Element): boolean =>
      texts.some(({ textNode }) => parent.contains(textNode) && !holder.contains(textNode)) ||
      marked.some(({ root }) => parent.contains(root) && !holder.contains(root));

    const addsAFieldOfRows = (parent: Element, root: Element): boolean =>
      [...parent.querySelectorAll(MARKED_FIELD_OF_ROWS)].some((field) => !root.contains(field));

    const rootAroundMarkers = ({ row, textNodes }: RowWithMarkers): HTMLElement | null => {
      const holder = elementHolding(textNodes);
      if (!holder || holder === main || !main.contains(holder)) return null;
      if (holder.hasAttribute(DATA_VE_ROW_ATTR) || holdsAnotherRow(holder, row)) return null;
      let root = holder;
      for (
        let parent = root.parentElement;
        parent && parent !== main && !isMarkedByThePage(parent);
        parent = parent.parentElement
      ) {
        if (addsMarkedContent(parent, holder) || holdsContentBeside(parent, root)) break;
        if (addsAFieldOfRows(parent, root)) break;
        root = parent;
      }
      return root;
    };

    const foundByMarkers = [...rowsWithMarkers()].flatMap(([address, withMarkers]) => {
      if (markedAddresses.has(address)) return [];
      const root = rootAroundMarkers(withMarkers);
      return root ? [{ ...withMarkers.row, root }] : [];
    });

    const keyOfMarkers = (row: PageRow): string | undefined =>
      rowsWithMarkers().get(addressOf(row))?.row.key;
    const markedWithKeys = marked.map((row) => {
      const key = row.key ?? keyOfMarkers(row);
      return key === undefined ? row : { ...row, key };
    });

    const byRoot = new Map<HTMLElement, PageRow[]>();
    const byAddress = new Map<string, PageRow>();
    for (const row of [...markedWithKeys, ...foundByMarkers]) {
      byRoot.set(row.root, [...(byRoot.get(row.root) ?? []), row]);
      if (!byAddress.has(addressOf(row))) byAddress.set(addressOf(row), row);
    }
    for (const rows of byRoot.values()) rows.sort((one, other) => depthOf(other) - depthOf(one));
    return { byAddress, byRoot };
  };

  const foundRows = (): FoundRows => {
    found ??= find();
    return found;
  };

  return {
    chainAt(element) {
      const { byRoot } = foundRows();
      const chain: PageRow[] = [];
      for (
        let at: Element | null = element;
        at && at !== main && main.contains(at);
        at = at.parentElement
      ) {
        if (at instanceof HTMLElement) chain.push(...(byRoot.get(at) ?? []));
      }
      return chain;
    },
    dispose() {
      stopTracking();
      remarks.disconnect();
      listeners.clear();
      matches.clear();
      found = null;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    holdsRowIn: (element) =>
      [...foundRows().byRoot.keys()].some((root) => root !== element && element.contains(root)),
    rowAt: (address) => foundRows().byAddress.get(address) ?? null,
    rowsOfTheFieldOf: (row) =>
      [...foundRows().byAddress.values()].filter(
        (other) => rowsFieldAddressOf(other) === rowsFieldAddressOf(row)
      ),
    rowsAround(element) {
      const root = element.closest<HTMLElement>(MARKED_FIELD_OF_ROWS);
      const marked = root && root !== main && main.contains(root) ? readMarkedRows(root) : null;
      if (!root || !marked || marked.readInLocale !== undefined) return null;
      const { readInLocale: _readInLocale, ...field } = marked;
      return { ...field, root };
    },
    rowsOf: (fieldAddress) =>
      [...foundRows().byAddress.values()].filter((row) => rowsFieldAddressOf(row) === fieldAddress),
  };
}
