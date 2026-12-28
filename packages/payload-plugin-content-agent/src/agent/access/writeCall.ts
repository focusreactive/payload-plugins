import { AsyncLocalStorage } from "node:async_hooks";
import { isRecord } from "../../borders.js";
import type { DocId } from "../../borders.js";
import type { AccessTarget } from "./entities.js";

type Values = Record<string, unknown>;

/** What a write knows about a document that the record of the change does not. */
interface WrittenDocument {
  /** The written fields with rows, as they were before the first write, encrypted. */
  full?: Record<string, string>;
  /** The saved document. Set when the rules of the site took a change out of the write. */
  saved?: Values;
}

/** One call of a write tool of the agent. */
export interface WriteCall {
  /** The fields that the model wrote itself. A tool adds more: copied, repaired or empty ones. */
  modelData?: Values;
  /** The changes that the access rules took out of the writes of this call. */
  leftOut: Set<string>;
  documents: Map<string, WrittenDocument>;
}

const currentCall = new AsyncLocalStorage<WriteCall>();

export const newWriteCall = (modelData?: Values): WriteCall => ({
  modelData,
  leftOut: new Set(),
  documents: new Map(),
});

export const duringWriteCall = <Result>(call: WriteCall, run: () => Result): Result =>
  currentCall.run(call, run);

export const writeCall = (): WriteCall | undefined => currentCall.getStore();

/** `locale` is the written one: name the default locale when the call has none. */
export const documentKey = (
  { collection, global }: AccessTarget,
  id: DocId | undefined,
  locale: string | undefined
): string =>
  JSON.stringify(global ? [`global:${global}`, global, locale] : [collection, String(id), locale]);

/** Notes a fact about a written document: the oldest state of a field and the newest save stay. */
export function noteDocument(key: string, { full, saved }: WrittenDocument): void {
  const documents = writeCall()?.documents;
  const known = documents?.get(key);

  documents?.set(key, {
    full: full || known?.full ? { ...full, ...known?.full } : undefined,
    saved: saved ?? known?.saved,
  });
}

export const writtenDocument = (key: string): WrittenDocument =>
  writeCall()?.documents.get(key) ?? {};

/** Whether the data holds the field, in any row. */
export function holdsPath(data: unknown, path: string): boolean {
  const [name, ...rest] = path.split(".");

  if (Array.isArray(data)) return data.some((item) => holdsPath(item, path));
  if (!isRecord(data) || !(name in data)) return false;

  return !rest.length || holdsPath(data[name], rest.join("."));
}
