import { TranslatorConfigError } from "../../../../../core/errors/index.js";

export const staleJobTimeoutOf = (option: number | undefined, fallbackMs: number): number => {
  const staleJobTimeoutMs = option ?? fallbackMs;
  if (!Number.isFinite(staleJobTimeoutMs) || staleJobTimeoutMs <= 0) {
    throw new TranslatorConfigError(
      `[payload-plugin-translator] staleJobTimeoutMs must be a positive finite number (got ${staleJobTimeoutMs})`
    );
  }
  return staleJobTimeoutMs;
};
