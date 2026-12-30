export function getCookie(name: string) {
  if (typeof document === "undefined") return null;

  const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`, "u"));

  if (!match) return null;

  const value = match[1];

  try {
    return value != null ? decodeURIComponent(value) : null;
  } catch {
    return null;
  }
}
