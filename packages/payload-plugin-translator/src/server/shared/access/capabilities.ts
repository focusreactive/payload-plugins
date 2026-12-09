import type { TranslatorCapability } from "../../../types/TranslatorAccess.types.js";

const PRESENT: Record<TranslatorCapability, true> = {
  translate: true,
  translateInBulk: true,
  publish: true,
  manageJobs: true,
};

export const EVERY_CAPABILITY = Object.keys(PRESENT) as readonly TranslatorCapability[];
