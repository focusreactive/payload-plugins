import type { TranslatorGuard } from "../../shared/index.js";
import { parseInput } from "../../shared/index.js";

import type { StalenessConfig } from "./model.js";
import { DismissStalenessInputSchema } from "./model.js";
import { GetDocumentStalenessHandler } from "./getDocumentStaleness.handler.js";
import { DismissStalenessHandler } from "./dismissStaleness.handler.js";

export function registerStalenessRoutes(
  guard: TranslatorGuard,
  deps: Omit<StalenessConfig, "guard">
): void {
  const config = { ...deps, guard };
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "get",
    path: "/stale/:collection_slug/:collection_id",
    handler: new GetDocumentStalenessHandler(config).handle,
  });
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "post",
    path: "/stale/dismiss",
    input: (raw) => parseInput(DismissStalenessInputSchema, raw),
    handler: new DismissStalenessHandler(config).handle,
  });
}
