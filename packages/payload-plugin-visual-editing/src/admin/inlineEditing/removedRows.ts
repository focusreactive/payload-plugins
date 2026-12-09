import type { FormState } from "payload";

import type { VeRowSide } from "../../shared/protocol.js";

export type RemovedRow = {
  formOf: string;
  shape: string;
  parentRowIds: readonly string[];
  beside: string | null;
  side: VeRowSide;
  rowId: string;
  blockType?: string;
  state: FormState;
  holdsValuesOfOtherLocales: boolean;
};

export interface RemovedRows {
  keep(removed: RemovedRow): string;
  kept(token: string): RemovedRow | null;
  forget(): void;
}

type Kept = { token: string; removed: RemovedRow; keptAt: number };

export const REMOVED_ROW_KEPT_MS = 60_000;

export function createRemovedRows(): RemovedRows {
  let latest: Kept | null = null;
  let tokenCount = 0;
  const tokenPrefix = Math.random().toString(36).slice(2);

  return {
    forget() {
      latest = null;
    },
    keep(removed) {
      tokenCount += 1;
      const token = `${tokenPrefix}-${tokenCount}`;
      latest = { keptAt: Date.now(), removed, token };
      return token;
    },
    kept(token) {
      if (!latest || latest.token !== token) return null;
      if (Date.now() - latest.keptAt >= REMOVED_ROW_KEPT_MS) {
        latest = null;
        return null;
      }
      return latest.removed;
    },
  };
}
