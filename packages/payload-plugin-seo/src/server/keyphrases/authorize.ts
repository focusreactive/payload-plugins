import { type Caller, GuardError } from "@focus-reactive/payload-plugin-guard";
import { NotFound, type PayloadRequest } from "payload";
import { PLUGIN_NAME } from "../../constants";
import { readDocId } from "../../keyphrases/docTarget";
import { invalidRequest, readObject } from "../http";
import type { DocRef, KeyphraseScope, SeoGuard } from "./types";

export interface DocAccess {
  req: PayloadRequest;
  caller: Caller;
  guard: SeoGuard;
  scope: KeyphraseScope;
}

export function resolveLocale(req: PayloadRequest, locale: unknown, scope: KeyphraseScope): string {
  const { localization } = req.payload.config;
  if (!localization) return scope.locales[0] ?? invalidRequest();

  return typeof locale === "string" && localization.localeCodes.includes(locale)
    ? locale
    : invalidRequest();
}

export async function readReadableDoc(
  { req, caller, guard, scope }: DocAccess,
  source: unknown
): Promise<DocRef> {
  const fields = readObject(source);
  const collection = guard.slug(fields.collection);
  const docId = readDocId(fields.docId) ?? invalidRequest();
  const locale = resolveLocale(req, fields.locale, scope);

  try {
    const doc = await caller.findByID({ collection, id: docId, depth: 0, select: {} });

    return { collection, docId: String(doc.id), locale };
  } catch (err) {
    if (!(err instanceof NotFound)) {
      req.payload.logger.warn({ err }, `[${PLUGIN_NAME}] keyphrase access check failed`);
    }
    throw new GuardError(404, "Not Found");
  }
}

export function canUpdateDoc(caller: Caller, ref: DocRef): Promise<boolean> {
  return caller.can("update", { collection: ref.collection, id: ref.docId });
}
