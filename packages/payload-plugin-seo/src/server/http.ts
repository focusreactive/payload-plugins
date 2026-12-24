import { GuardError } from "@focus-reactive/payload-plugin-guard";

export function invalidRequest(): never {
  throw new GuardError(400, "Invalid request");
}

export function readObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return invalidRequest();

  return raw as Record<string, unknown>;
}
