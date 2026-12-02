import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

export const safeEqual = (a: string, b: string): boolean =>
  typeof a === "string" && typeof b === "string" && timingSafeEqual(digest(a), digest(b));

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export const escapeHtml = (text: string): string =>
  String(text).replace(/[&<>"']/gu, (char) => HTML_ESCAPES[char] ?? char);

export const sandboxHeaders = (): Record<string, string> => ({
  "Content-Security-Policy": "sandbox",
  "X-Content-Type-Options": "nosniff",
});

export const publicUser = (
  user: { id: number | string } | null | undefined,
  nameField: string
): { id: number | string; name: string | null } | null => {
  if (!user) {
    return null;
  }
  const name = (user as Record<string, unknown>)[nameField];
  return { id: user.id, name: typeof name === "string" && name.trim() ? name : null };
};
