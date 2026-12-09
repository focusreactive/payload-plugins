import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";
import { TranslatorConfigError } from "../../../core/errors/index.js";

import { TRANSLATOR_NAMESPACE } from "./builtInNames.js";
import { TRANSLATE } from "./rights.js";
import type { RightReference } from "./ModuleRoute.types.js";

type ModuleRights = {
  readonly name: string;
  readonly rights: Readonly<Record<string, TranslatorGate>>;
};

function ownGates(
  moduleName: string,
  rights: Readonly<Record<string, TranslatorGate>>
): ReadonlyMap<string, TranslatorGate> {
  const gates = new Map<string, TranslatorGate>();
  for (const key of Object.keys(rights)) {
    const gate: unknown = rights[key];
    if (typeof gate !== "function") {
      throw new TranslatorConfigError(
        `payload-plugin-translator: right "${key}" of module "${moduleName}" is not a function. ` +
          "Every right is a gate that answers yes or no."
      );
    }
    gates.set(key, gate as TranslatorGate);
  }
  return gates;
}

export class RightTable {
  private readonly byModule: ReadonlyMap<string, ReadonlyMap<string, TranslatorGate>>;

  constructor(translate: TranslatorGate, modules: readonly ModuleRights[]) {
    const byModule = new Map<string, ReadonlyMap<string, TranslatorGate>>();
    byModule.set(TRANSLATOR_NAMESPACE, new Map([[TRANSLATE.right, translate]]));
    for (const { name, rights } of modules) byModule.set(name, ownGates(name, rights));
    this.byModule = byModule;
  }

  resolve(reference: RightReference): TranslatorGate | undefined {
    return this.byModule.get(reference.module)?.get(reference.right);
  }
}
