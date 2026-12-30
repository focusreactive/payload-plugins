const isId = (value: unknown): value is number | string =>
  (typeof value === "number" && Number.isFinite(value)) ||
  (typeof value === "string" && value !== "");

export const resolveId = (value: unknown): number | string | null => {
  const id =
    typeof value === "object" && value !== null && "id" in value
      ? (value as { id: unknown }).id
      : value;
  return isId(id) ? id : null;
};
