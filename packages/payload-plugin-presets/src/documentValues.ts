export type DocumentId = number | string;

export const TENANT_FIELD = "tenant";

export const BLOCK_TYPE_KEY = "blockType";

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const idOf = (value: unknown): DocumentId | undefined => {
  if (typeof value === "string" && value !== "") return value;
  if (typeof value === "number") return value;
  return isRecord(value) ? idOf(value.id) : undefined;
};
