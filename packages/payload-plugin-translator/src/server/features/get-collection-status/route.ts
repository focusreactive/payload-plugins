import type { TranslatorGuard } from "../../shared/index.js";

import type { GetCollectionStatusDeps } from "./handler.js";
import { GetCollectionStatusHandler } from "./handler.js";

export function registerGetCollectionStatusRoute(
  guard: TranslatorGuard,
  deps: Omit<GetCollectionStatusDeps, "guard">
): void {
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "get",
    path: "/collection/:collection_slug",
    handler: new GetCollectionStatusHandler({ ...deps, guard }).handle,
  });
}
