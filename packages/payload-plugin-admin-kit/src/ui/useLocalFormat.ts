"use client";

import { useTimeZone } from "./useTimeZone";

const NBSP = "\u00A0";

export const useLocalFormat = (
  language: string,
  options: Intl.DateTimeFormatOptions
): ((date: Date) => string) => {
  const timeZone = useTimeZone();
  return (date) =>
    timeZone === null
      ? NBSP
      : new Intl.DateTimeFormat(language, { ...options, timeZone }).format(date);
};
