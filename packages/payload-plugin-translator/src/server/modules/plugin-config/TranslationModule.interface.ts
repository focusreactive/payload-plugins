import type { Payload } from "payload";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";
import type { RunTarget } from "../translation-run/index.js";

import type { ModuleContext } from "./types.js";

export type ModuleBeforeTranslation = {
  readonly payload: Payload;
  readonly target: RunTarget;
  readonly sourceData: Record<string, unknown>;
};

/**
 * What this module's `beforeTranslation` returned in the same attempt; `{}` when it returned none.
 */
type OwnModuleState = Readonly<Record<string, unknown>>;

export type ModuleAfterSave = {
  readonly payload: Payload;
  readonly target: RunTarget;
  readonly moduleState: OwnModuleState;
};

/**
 * Create one with a built-in factory and list it in `translatorPlugin({ modules })`; writing your own
 * is not supported yet.
 *
 * A module's `name` matches `[a-z0-9][a-z0-9_-]*`, is unique across `modules`, and is neither
 * `translator`, nor starts with `translator:`, nor is a first segment the plugin's own routes use or
 * hold back. Its routes live under `{basePath}/{name}`.
 *
 * The hooks run once per target locale and attempt. `beforeTranslation` may run again on a retry, so
 * it must survive a replay. `afterSave` runs once the target locale is saved, before publishing, and
 * only when something was sent to the provider; an attempt that sends nothing does not call it. The saved locale is a draft until publishing, so read
 * it with `draft: true`. Writes to the run's own collection are refused.
 *
 * A throw in a hook is logged under the module's name and the run continues without that module's
 * contribution when the runner supplies no transaction, which is the default runner. Under a runner
 * that supplies a transaction, a throw fails the attempt and rolls its save back; the module's own
 * writes stay, because they are outside the attempt, and a read inside the transaction does not see
 * the save. When the attempts run out, the hooks are not called again: the final outcome reaches the
 * host through the plugin's `lifecycle` callbacks, once per locale.
 *
 * One instance serves every concurrent translation: keep per-run state in `moduleState`, never on
 * the instance. A module sees only its own `moduleState`; do not rely on the order of `modules`.
 *
 * @since 1.0.0
 */
export interface TranslationModule {
  readonly name: string;
  readonly rights?: Readonly<Record<string, TranslatorGate>>;
  setup?(ctx: ModuleContext): void;
  beforeTranslation?(
    data: ModuleBeforeTranslation
  ): Promise<{ readonly moduleState?: OwnModuleState }>;
  afterSave?(data: ModuleAfterSave): Promise<void>;
}
