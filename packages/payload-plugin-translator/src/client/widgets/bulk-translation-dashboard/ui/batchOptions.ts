import { anewConsequences } from "../../../entities/translation/index.js";

import type { BatchOptions } from "./CollectionPanel.types.js";

export const ANEW_HINT = `Each document is translated again from the original in each locale: ${anewConsequences("that locale")}`;

const UNLINKED_ANEW_WARNING = `Each document whose blocks have no links is translated again from the original in that locale: ${anewConsequences("that locale")}`;

export const FIRST_OPTIONS: BatchOptions = { onlyBehind: false, anew: false, unlinked: "skip" };

export function anewWarning({ anew, unlinked }: BatchOptions): string | null {
  if (anew) return ANEW_HINT;
  if (unlinked === "rebuild") return UNLINKED_ANEW_WARNING;
  return null;
}
