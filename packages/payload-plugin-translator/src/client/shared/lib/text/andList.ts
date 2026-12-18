const AND = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

export function andList(items: readonly string[]): string {
  return AND.format(items);
}
