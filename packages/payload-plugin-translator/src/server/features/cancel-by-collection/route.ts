import type { TranslatorGuard } from "../../shared/index.js";
import { parseInput } from "../../shared/index.js";

import type { CancelByCollectionDeps } from "./handler.js";
import { CancelByCollectionHandler } from "./handler.js";
import { CancelByCollectionInputSchema } from "./model.js";

export function registerCancelByCollectionRoute(
  guard: TranslatorGuard,
  deps: Omit<CancelByCollectionDeps, "guard">
): void {
  guard.endpoint({
    kind: "panel",
    capability: "translateInBulk",
    method: "delete",
    path: "/cancel-by-collection",
    input: (raw) => parseInput(CancelByCollectionInputSchema, raw),
    handler: new CancelByCollectionHandler({ ...deps, guard }).handle,
  });
}
