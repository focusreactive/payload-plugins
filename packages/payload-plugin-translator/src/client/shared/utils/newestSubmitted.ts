export function newestSubmitted<T extends { submittedAt: number }>(items: readonly T[]): T | null {
  return items.reduce<T | null>(
    (newest, item) => (newest === null || item.submittedAt > newest.submittedAt ? item : newest),
    null
  );
}
