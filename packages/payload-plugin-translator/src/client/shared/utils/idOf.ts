import type { DocumentId } from "../../../types/wire/primitives";

export function idOf(value: unknown): DocumentId | null {
  if (typeof value === "string") return value;
  return typeof value === "number" ? String(value) : null;
}
