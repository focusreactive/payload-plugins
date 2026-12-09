import type { PlainObject } from "../../shared/plainObject.js";
import type { VeLiveDocument } from "../../shared/protocol.js";

import { savedAtOf } from "../reportedSaves.js";

export type FormWrittenElsewhere = {
  document(): VeLiveDocument | null;
  savedAt(): number;
  isModified(): boolean;
  isSaving(): boolean;
  reload(stored: PlainObject, savedAt: number): Promise<void>;
  warn(): void;
};

export type ReadStored = (document: VeLiveDocument) => Promise<PlainObject | null>;

const timeOf = (stored: PlainObject): number | null => {
  const savedAt = savedAtOf(stored);
  const time = savedAt === undefined ? Number.NaN : Date.parse(savedAt);
  return Number.isNaN(time) ? null : time;
};

export function watchWrittenElsewhere(
  view: Window,
  form: FormWrittenElsewhere,
  readStored: ReadStored
): () => void {
  let isChecking = false;
  let warnedOf: number | null = null;

  const check = async () => {
    const document = form.document();
    if (isChecking || !document || form.isSaving()) return;
    isChecking = true;
    try {
      const stored = await readStored(document);
      const savedAt = stored && timeOf(stored);
      if (!stored || savedAt === null || savedAt <= form.savedAt() || form.isSaving()) return;
      if (!form.isModified()) {
        await form.reload(stored, savedAt);
        return;
      }
      if (warnedOf === savedAt) return;
      warnedOf = savedAt;
      form.warn();
    } finally {
      isChecking = false;
    }
  };

  const checkWhenShown = () => {
    if (view.document.visibilityState === "visible") void check();
  };

  view.addEventListener("focus", checkWhenShown);
  view.document.addEventListener("visibilitychange", checkWhenShown);
  return () => {
    view.removeEventListener("focus", checkWhenShown);
    view.document.removeEventListener("visibilitychange", checkWhenShown);
  };
}
