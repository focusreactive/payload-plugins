export function rebuildConsequences(owner: string): string {
  return `Every text is translated again, and blocks that exist only in ${owner} are removed; fields that are not translated keep their values.`;
}
