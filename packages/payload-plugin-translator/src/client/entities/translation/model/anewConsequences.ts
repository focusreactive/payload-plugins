export function anewConsequences(owner: string): string {
  return `every translated text is replaced, and blocks only ${owner} has are removed. Fields that are not translated keep their values.`;
}
