import type { EndpointCaller } from "../../shared/endpointCaller.js";
import type { VeDocument, VeDocumentInfo } from "../../shared/protocol.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { VE_DOCUMENTS_LIMIT, VE_DOCUMENTS_PATH } from "../../shared/protocol.js";
import { documentAddressOf, isVeDocument, veDocumentOf } from "../../shared/veDocument.js";

export type DocumentsDeps = {
  callerOf(): EndpointCaller | null;
  getLocale(): string | undefined;
  onAnswered?(): void;
};

export interface Documents {
  infoOf(document: VeDocument): VeDocumentInfo | undefined;
  want(documents: Iterable<VeDocument>): void;
  askWanted(): void;
  dispose(): void;
}

type Known = VeDocumentInfo | "asked" | "unknown";

const EDITED_WHERE: ReadonlySet<unknown> = new Set(["inline", "admin"]);

const readInfo = (value: unknown): VeDocumentInfo | null => {
  if (!isPlainObject(value) || !isVeDocument(value)) return null;
  const { inline, label, reason, title } = value;
  if (!EDITED_WHERE.has(inline) || typeof label !== "string") return null;
  return {
    ...veDocumentOf(value),
    inline: inline as VeDocumentInfo["inline"],
    label,
    ...((reason === "no-drafts" || reason === "read-only") && { reason }),
    ...(typeof title === "string" && { title }),
  };
};

const infosOf = (answer: unknown): VeDocumentInfo[] => {
  if (!isPlainObject(answer) || !Array.isArray(answer.documents)) return [];
  return answer.documents.map(readInfo).filter((info) => info !== null);
};

const inChunks = <Item>(items: readonly Item[], size: number): Item[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size)
  );

export function createDocuments({ callerOf, getLocale, onAnswered }: DocumentsDeps): Documents {
  const known = new Map<string, Known>();
  const wanted = new Map<string, VeDocument>();
  let isFlushQueued = false;
  let isDisposed = false;

  const keyOf = (document: VeDocument, locale = getLocale()): string =>
    JSON.stringify([documentAddressOf(document), locale ?? null]);

  const ask = async (caller: EndpointCaller, documents: VeDocument[], locale?: string) => {
    const reply = await caller.post(VE_DOCUMENTS_PATH, {
      documents,
      ...(locale !== undefined && { locale }),
    });
    if (isDisposed) return;
    const infos = reply.ok ? infosOf(reply.answer) : [];
    for (const info of infos) known.set(keyOf(info, locale), info);
    for (const document of documents) {
      const key = keyOf(document, locale);
      if (known.get(key) === "asked") known.set(key, "unknown");
    }
    if (infos.length > 0) onAnswered?.();
  };

  const flush = () => {
    isFlushQueued = false;
    const caller = callerOf();
    if (!caller || isDisposed) return;
    const locale = getLocale();
    const documents = [...wanted.values()];
    wanted.clear();
    for (const document of documents) known.set(keyOf(document, locale), "asked");
    for (const chunk of inChunks(documents, VE_DOCUMENTS_LIMIT)) void ask(caller, chunk, locale);
  };

  const askWanted = () => {
    if (wanted.size === 0 || isFlushQueued) return;
    isFlushQueued = true;
    queueMicrotask(flush);
  };

  const want = (documents: Iterable<VeDocument>) => {
    for (const document of documents) {
      const key = keyOf(document);
      if (!known.has(key)) wanted.set(key, veDocumentOf(document));
    }
    askWanted();
  };

  return {
    askWanted,
    dispose() {
      isDisposed = true;
      wanted.clear();
    },
    infoOf(document) {
      const held = known.get(keyOf(document));
      if (held === undefined) want([document]);
      return typeof held === "object" ? held : undefined;
    },
    want,
  };
}
