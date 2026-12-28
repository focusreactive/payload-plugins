import { isRecord } from "../../borders.js";

/** The forms in which Payload and the tools leave a field empty. */
export const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length);

const isScalarId = (value: unknown): value is string | number =>
  typeof value === "string" || typeof value === "number";

/** A field whose value has its own types: there "3" and 3 differ, and so do "" and null. */
const EXACT_TYPES = new Set(["json", "code"]);

const timeOf = (value: unknown): number => new Date(value as string).getTime();

/** The same stored value. An id may arrive as text, and an empty field in several forms. */
export function sameValue(left: unknown, right: unknown, fieldType?: string): boolean {
  if (fieldType && EXACT_TYPES.has(fieldType))
    return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  if (isEmpty(left) || isEmpty(right)) return isEmpty(left) && isEmpty(right);
  if (fieldType === "date" || left instanceof Date || right instanceof Date)
    return timeOf(left) === timeOf(right);
  if (isScalarId(left) && isScalarId(right)) return String(left) === String(right);
  if (Array.isArray(left) && Array.isArray(right))
    return (
      left.length === right.length && left.every((item, index) => sameValue(item, right[index]))
    );
  if (isRecord(left) && isRecord(right))
    return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) =>
      sameValue(left[key], right[key])
    );

  return left === right;
}
