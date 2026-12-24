const SKIPPED = "A document already queued or translating is skipped.";

export function barNotes(behindRule: boolean, skipped: number): string {
  const rule = behindRule
    ? "Only what is behind the original is translated."
    : "Every field of each document is translated.";
  return skipped > 0 ? `${rule} ${SKIPPED}` : rule;
}
