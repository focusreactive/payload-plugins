import { isRecord } from "./isRecord";

const NUL = "\u0000";

const withoutNul = (text: string): string => text.replaceAll(NUL, "");

function cleaned(value: unknown): unknown {
  if (typeof value === "string") return withoutNul(value);
  if (Array.isArray(value)) return value.map(cleaned);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [withoutNul(key), cleaned(entry)])
  );
}

export const withoutNulCharacters = <T>(value: T): T => cleaned(value) as T;
