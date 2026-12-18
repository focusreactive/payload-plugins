import { fenceUntrusted } from "@focus-reactive/payload-plugin-guard";

const fenceStrings = (value: unknown): unknown => {
  if (typeof value === "string") {
    return fenceUntrusted(value);
  }
  if (Array.isArray(value)) {
    return value.map(fenceStrings);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, key === "id" ? entry : fenceStrings(entry)])
    );
  }
  return value;
};

const PEOPLE_WRITTEN = ["text", "author", "resolvedBy", "mentions"] as const;

export const fenceComment = <C extends object>(comment: C | undefined) =>
  comment && {
    ...comment,
    ...Object.fromEntries(
      PEOPLE_WRITTEN.filter((key) => key in comment).map((key) => [
        key,
        fenceStrings((comment as Record<string, unknown>)[key]),
      ])
    ),
  };

export const fenceUsers = (users: unknown) => fenceStrings(users);
