import type { TranslatorAccess, TranslatorGate } from "../../../types/TranslatorAccess.types.js";

import { TranslatorConfigError } from "../../../core/errors/index.js";

import { BUILT_IN_MODULE_NAMES } from "./builtInNames.js";
import type { TranslationModule } from "./TranslationModule.interface.js";
import type { BuiltInInternals, ModuleContext } from "./types.js";
import type { ChainMember } from "../translation-run/index.js";

type BuiltIn = {
  setup(ctx: ModuleContext, internals: BuiltInInternals): void;
  rightsFromAccess?(access: TranslatorAccess): Readonly<Record<string, TranslatorGate>>;
  hooks: Pick<ChainMember, "beforeTranslation" | "afterSave">;
};

type BuiltInSpec = Omit<BuiltIn, "hooks"> & {
  name: string;
  hooks?: BuiltIn["hooks"];
};

const registry = new WeakMap<object, BuiltIn>();
const MINTED_NAMES: readonly string[] = Object.values(BUILT_IN_MODULE_NAMES);

const refuseACopy = (): never => {
  throw new TranslatorConfigError(
    "payload-plugin-translator: a built-in module was copied. List the factory's result itself in " +
      "`modules`; a spread or a renamed copy does not carry what the plugin keeps for it."
  );
};

export function registerBuiltIn({
  name,
  hooks,
  setup,
  rightsFromAccess,
}: BuiltInSpec): TranslationModule {
  if (!MINTED_NAMES.includes(name)) {
    throw new TranslatorConfigError(
      `payload-plugin-translator: "${name}" is not a built-in module name.`
    );
  }
  const minted: TranslationModule = Object.freeze({
    name,
    ...(rightsFromAccess ? { rights: Object.freeze({}) } : {}),
    setup: refuseACopy,
  });
  registry.set(minted, { setup, rightsFromAccess, hooks: hooks ?? {} });
  return minted;
}

export const builtInOf = (subject: TranslationModule): BuiltIn | undefined => {
  return registry.get(subject);
};
