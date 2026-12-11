/**
 * Normalizes a URL path segment.
 * - Ensures the path starts with a single slash
 * - Removes trailing slashes
 * - Handles empty/whitespace input
 *
 * @example
 * normalizePath('translate')      // '/translate'
 * normalizePath('/translate')     // '/translate'
 * normalizePath('/translate/')    // '/translate'
 * normalizePath('//translate//')  // '/translate'
 * normalizePath('')               // ''
 * normalizePath('  ')             // ''
 */
export function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "";

  let start = 0;
  let end = trimmed.length;
  while (start < end && trimmed[start] === "/") start += 1;
  while (end > start && trimmed[end - 1] === "/") end -= 1;

  return start < end ? `/${trimmed.slice(start, end)}` : "";
}
