import type { SelectType } from "payload";

export const segments = (path: string) => path.split(".");

export const valuesAt = (value: unknown, path: string[]): unknown[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => valuesAt(item, path));
  }
  if (value === null || value === undefined) {
    return [];
  }
  const [head, ...rest] = path;
  if (head === undefined) {
    return [value];
  }
  return typeof value === "object" ? valuesAt((value as Record<string, unknown>)[head], rest) : [];
};

export const keyOf = (value: unknown): string => {
  if (value && typeof value === "object") {
    const object = value as { value?: unknown; id?: unknown };
    return String(object.value ?? object.id);
  }
  return String(value);
};

export const selectOf = (paths: (string | undefined)[]): SelectType => {
  const select: Record<string, unknown> = {};
  for (const path of paths) {
    if (!path) {
      continue;
    }
    let node = select;
    const parts = segments(path);
    for (const [index, part] of parts.entries()) {
      if (index === parts.length - 1) {
        node[part] = true;
      } else {
        node[part] = typeof node[part] === "object" ? node[part] : {};
        node = node[part] as Record<string, unknown>;
      }
    }
  }
  return (Object.keys(select).length > 0 ? select : { id: true }) as SelectType;
};
