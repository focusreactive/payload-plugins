import { builtInOf } from "./builtInRegistry";
import type { TranslationModule } from "./TranslationModule.interface";

export function withOneName(module: TranslationModule): TranslationModule {
  if (builtInOf(module)) return module;
  const { name, rights, setup, beforeTranslation, afterSave } = module;
  return {
    name,
    ...(rights && { rights }),
    ...(setup && { setup: setup.bind(module) }),
    ...(beforeTranslation && { beforeTranslation: beforeTranslation.bind(module) }),
    ...(afterSave && { afterSave: afterSave.bind(module) }),
  };
}
