import type { TranslatorGuard } from "../../shared/index.js";
import { parseInput } from "../../shared/index.js";

import type { EnqueueDeps } from "./handler.js";
import { EnqueueTranslationHandler } from "./handler.js";
import { EnqueueInputSchema } from "./model.js";

export function registerEnqueueRoute(
  guard: TranslatorGuard,
  deps: Omit<EnqueueDeps, "guard">
): void {
  const handler = new EnqueueTranslationHandler({ ...deps, guard });
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "post",
    path: "/enqueue",
    input: (raw) => parseInput(EnqueueInputSchema, raw),
    handler: handler.handle,
  });
}
