import type { TranslatorGuard } from "../../shared/index.js";
import { parseInput } from "../../shared/index.js";

import type { FieldTranslationConfig } from "./model.js";
import { FieldTranslationInputSchema } from "./model.js";
import { TranslateFieldHandler } from "./handler.js";

export function registerFieldRoute(guard: TranslatorGuard, config: FieldTranslationConfig): void {
  guard.endpoint({
    kind: "panel",
    capability: "translate",
    method: "post",
    path: "/field",
    input: (raw) => parseInput(FieldTranslationInputSchema, raw),
    handler: new TranslateFieldHandler({ ...config, guard }).handle,
  });
}
