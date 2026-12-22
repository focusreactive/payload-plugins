import { isRecord } from "../../borders.js";
import type { PayloadDoc } from "../../borders.js";

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null));

const idOf = (value: unknown): string | undefined =>
  isRecord(value) && value.id !== undefined && value.id !== null ? String(value.id) : undefined;

function common(answer: unknown, view: unknown): unknown {
  if (Array.isArray(answer) && Array.isArray(view)) {
    const byId = new Map(view.map((item: unknown) => [idOf(item), item]));

    return view.length === answer.length
      ? view.map((item: unknown, index) => common(answer[index], item))
      : answer.flatMap((item: unknown) => {
          const id = idOf(item);

          return id !== undefined && byId.has(id) ? [common(item, byId.get(id))] : [];
        });
  }

  if (isRecord(answer) && isRecord(view))
    return Object.fromEntries(
      Object.entries(view).flatMap(([key, value]) =>
        key in answer ? [[key, common(answer[key], value)]] : []
      )
    );

  // The person may read this value: where the two differ in form, their own view holds.
  return view;
}

/** The part of a document that both the MCP key and the person can read. */
export const readableByBoth = (answer: PayloadDoc, view: object): PayloadDoc =>
  common(answer, plain(view)) as PayloadDoc;
