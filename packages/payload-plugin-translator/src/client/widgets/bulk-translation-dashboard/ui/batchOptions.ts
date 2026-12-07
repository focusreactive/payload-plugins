import { rebuildConsequences } from "../../../entities/translation/index.js";

import type { BatchOptions } from "./CollectionPanel.types.js";

export const REBUILD_HINT = rebuildConsequences("a target locale");

const UNLINKED_REBUILD_WARNING =
  "Lists whose blocks have no links are rebuilt from the source locale: their blocks are replaced by the source's.";

export const FIRST_OPTIONS: BatchOptions = { onlyBehind: false, anew: false, unlinked: "skip" };

export function rebuildWarning({ anew, unlinked }: BatchOptions): string | null {
  if (anew) return REBUILD_HINT;
  if (unlinked === "rebuild") return UNLINKED_REBUILD_WARNING;
  return null;
}
