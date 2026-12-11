import type { IsoDateTime } from "../../../../types/wire/primitives.js";

const NO_NEWS_AFTER_MS = 5 * 60 * 1000;

export const hasGoneQuiet = (queuedAt: IsoDateTime, now: Date): boolean => {
  return now.getTime() - new Date(queuedAt).getTime() >= NO_NEWS_AFTER_MS;
};
