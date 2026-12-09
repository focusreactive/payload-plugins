import type { PlainObject } from "../../shared/plainObject.js";
import type { VeLiveDocument } from "../../shared/protocol.js";

import { savedAtOf } from "../reportedSaves.js";
import { watchAutosaves } from "./autosaveResponses.js";

export type FormWrittenElsewhere = {
  document(): VeLiveDocument | null;
  savedAt(): number | null;
  isModified(): boolean;
  isSaving(): boolean;
  reload(stored: PlainObject): Promise<void>;
  tellEditsDropped(): void;
  warn(): void;
};

export type ReadStored = (document: VeLiveDocument) => Promise<PlainObject | null>;

export const timeOf = (saved: unknown): number | null => {
  const savedAt = savedAtOf(saved);
  const time = savedAt === undefined ? Number.NaN : Date.parse(savedAt);
  return Number.isNaN(time) ? null : time;
};

const savedAsStored = (stored: PlainObject): Response =>
  Response.json({ doc: stored, message: "" });

export function watchWrittenElsewhere(
  view: Window,
  form: FormWrittenElsewhere,
  readStored: ReadStored
): () => void {
  let checking: Promise<PlainObject | null> | null = null;
  let warnedOf: number | null = null;

  const reloadedWith = async (document: VeLiveDocument): Promise<PlainObject | null> => {
    const wasModified = form.isModified();
    const knownSavedAt = form.savedAt();
    const stored = await readStored(document);
    const savedAt = stored && timeOf(stored);
    if (!stored || savedAt === null || knownSavedAt === null || savedAt <= knownSavedAt) {
      return null;
    }
    if (wasModified) {
      if (warnedOf !== savedAt) form.warn();
      warnedOf = savedAt;
      return null;
    }
    const dropsEdits = form.isModified();
    await form.reload(stored);
    if (dropsEdits) form.tellEditsDropped();
    return stored;
  };

  const check = () => {
    const document = form.document();
    if (checking || !document || form.isSaving()) return;
    const checked = async (): Promise<PlainObject | null> => {
      try {
        return await reloadedWith(document);
      } catch {
        return null;
      } finally {
        checking = null;
      }
    };
    checking = checked();
  };

  const checkWhenShown = () => {
    if (view.document.visibilityState === "visible") check();
  };

  const stopHoldingAutosaves = watchAutosaves(view, {
    document: () => form.document(),
    ended: () => undefined,
    held: () => {
      const awaited = checking;
      if (!awaited) return null;
      const answer = async () => {
        const stored = await awaited;
        return stored && savedAsStored(stored);
      };
      return answer();
    },
    started: () => undefined,
  });

  view.addEventListener("focus", checkWhenShown);
  view.document.addEventListener("visibilitychange", checkWhenShown);
  return () => {
    stopHoldingAutosaves();
    view.removeEventListener("focus", checkWhenShown);
    view.document.removeEventListener("visibilitychange", checkWhenShown);
  };
}
