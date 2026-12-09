import type { AfterSave, BeforeTranslation, ChainMember } from "../translation-run/index.js";

import { asObject } from "../../../core/kernel/utils/asObject.js";

import { builtInOf } from "./builtInRegistry.js";
import type { TranslationModule } from "./TranslationModule.interface.js";

function narrowed(module: TranslationModule): ChainMember {
  const { name } = module;
  return {
    name,
    ...(module.beforeTranslation && {
      async beforeTranslation({ payload, target, sourceData }: BeforeTranslation) {
        const returned = await module.beforeTranslation?.({ payload, target, sourceData });
        return returned?.moduleState ? { moduleState: { [name]: returned.moduleState } } : {};
      },
    }),
    ...(module.afterSave && {
      async afterSave({ payload, target, moduleState }: AfterSave) {
        await module.afterSave?.({ payload, target, moduleState: asObject(moduleState[name]) });
      },
    }),
  };
}

export function toChainMember(module: TranslationModule): ChainMember {
  const builtIn = builtInOf(module);
  return builtIn ? { name: module.name, ...builtIn.hooks } : narrowed(module);
}
