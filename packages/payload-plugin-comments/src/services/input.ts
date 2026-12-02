import { GuardError } from "@focus-reactive/payload-plugin-guard";

export const recordOf = (raw: unknown): Record<string, unknown> => {
  if (raw === undefined) {
    return {};
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new GuardError(400, "Invalid input");
  }
  return raw as Record<string, unknown>;
};

export const listOf = (raw: unknown, max: number): Record<string, unknown>[] => {
  if (!Array.isArray(raw) || raw.length > max) {
    throw new GuardError(400, `Send at most ${max} items`);
  }
  return raw.map(recordOf);
};

export const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export const optionalString = (value: unknown, max: number, name: string): string | null => {
  if (value == null) {
    return null;
  }
  if (typeof value !== "string" || value.length > max) {
    throw new GuardError(400, `Invalid ${name}`);
  }
  return value;
};
