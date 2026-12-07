import type { TranslatorGuard } from "../../shared/index.js";

import type { GetDocumentStatusDeps } from "./handler.js";
import { GetDocumentStatusHandler } from "./handler.js";

export function registerGetDocumentStatusRoute(
  guard: TranslatorGuard,
  deps: Omit<GetDocumentStatusDeps, "guard">
): void {
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "get",
    path: "/document/:collection_slug/:collection_id",
    handler: new GetDocumentStatusHandler({ ...deps, guard }).handle,
  });
}
