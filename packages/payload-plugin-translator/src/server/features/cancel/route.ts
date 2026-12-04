import type { TranslatorGuard } from "../../shared/index.js";
import { parseInput } from "../../shared/index.js";

import type { CancelDeps } from "./handler.js";
import { CancelHandler } from "./handler.js";
import { CancelInputSchema } from "./model.js";

export function registerCancelRoute(guard: TranslatorGuard, deps: CancelDeps): void {
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "delete",
    path: "/cancel",
    input: (raw) => parseInput(CancelInputSchema, raw),
    handler: new CancelHandler(deps).handle,
  });
}
