import type { TranslatorGate } from "../../../types/TranslatorAccess.types";

import { TranslatorConfigError } from "../../../core/errors/index";

import { BUILT_IN_MODULE_NAMES } from "./builtInNames";
import type { TranslationModule } from "./TranslationModule.interface";
import type { BuiltInInternals, ModuleContext } from "./types";
import type { ChainMember } from "../translation-run/index";

type BuiltIn = {
  setup(ctx: ModuleContext, internals: BuiltInInternals): void;
  hooks: Pick<ChainMember, "beforeTranslation" | "afterSave">;
};

type BuiltInSpec = Omit<BuiltIn, "hooks"> & {
  name: string;
  rights?: Readonly<Record<string, TranslatorGate>>;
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

export function registerBuiltIn({ name, hooks, setup, rights }: BuiltInSpec): TranslationModule {
  if (!MINTED_NAMES.includes(name)) {
    throw new TranslatorConfigError(
      `payload-plugin-translator: "${name}" is not a built-in module name.`
    );
  }
  const minted: TranslationModule = Object.freeze({
    name,
    ...(rights ? { rights } : {}),
    setup: refuseACopy,
  });
  registry.set(minted, { setup, hooks: hooks ?? {} });
  return minted;
}

export const builtInOf = (subject: TranslationModule): BuiltIn | undefined => {
  return registry.get(subject);
};
