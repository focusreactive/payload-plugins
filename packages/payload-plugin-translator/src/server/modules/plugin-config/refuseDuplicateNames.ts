import { TranslatorConfigError } from "../../../core/errors/index.js";

import type { TranslationModule } from "./TranslationModule.interface.js";

export function refuseDuplicateNames(chain: readonly TranslationModule[]): void {
  const seen = new Set<string>();
  for (const member of chain) {
    if (seen.has(member.name)) {
      throw new TranslatorConfigError(
        `payload-plugin-translator: two modules are named "${member.name}". ` +
          "Module names must differ — each one keys its own state for the duration of a run."
      );
    }
    seen.add(member.name);
  }
}
