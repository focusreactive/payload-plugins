import { deliveredLocales } from "./deliveredLocales";
import type { PayloadJob } from "../store/index";

export const stillOwed = (job: PayloadJob, locales: readonly string[]): string[] => {
  const delivered = deliveredLocales(job);
  return locales.filter((locale) => !delivered.has(locale));
};
