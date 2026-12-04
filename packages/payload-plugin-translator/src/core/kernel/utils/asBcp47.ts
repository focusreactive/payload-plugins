/**
 * Payload accepts locale codes `Intl` rejects (`en_US`), so a non-canonical tag falls back to the
 * runtime default rather than throwing.
 */
export function asBcp47(locale: string): string | undefined {
  try {
    return Intl.getCanonicalLocales(locale)[0];
  } catch {
    return undefined;
  }
}
