import type { DocumentId } from "../../../types/wire/primitives.js";

export function idOf(value: unknown): DocumentId | null {
  if (typeof value === "string") return value;
  return typeof value === "number" ? String(value) : null;
}
