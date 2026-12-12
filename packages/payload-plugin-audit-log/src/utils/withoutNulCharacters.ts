const NUL = "\u0000";

const withoutNul = (text: string): string => text.replaceAll(NUL, "");

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

function cleaned(value: unknown): unknown {
  if (typeof value === "string") return withoutNul(value);
  if (Array.isArray(value)) return value.map(cleaned);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [withoutNul(key), cleaned(entry)])
  );
}

export const withoutNulCharacters = <T>(value: T): T => cleaned(value) as T;
