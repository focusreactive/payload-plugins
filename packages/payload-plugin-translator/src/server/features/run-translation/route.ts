import type { TranslatorGuard } from "../../shared/index.js";
import { parseInput } from "../../shared/index.js";

import type { RunDeps } from "./handler.js";
import { RunTranslationHandler } from "./handler.js";
import { RunInputSchema } from "./model.js";

export function registerRunRoute(guard: TranslatorGuard, deps: RunDeps): void {
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "post",
    path: "/run",
    input: (raw) => parseInput(RunInputSchema, raw),
    handler: new RunTranslationHandler(deps).handle,
  });
}
