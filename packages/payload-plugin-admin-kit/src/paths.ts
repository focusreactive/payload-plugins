import type { FlattenedField, PayloadRequest, SelectType } from "payload";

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

export const valueAt = (doc: unknown, path: string): unknown => {
  let value = doc;
  for (const part of segments(path)) {
    if (Array.isArray(value)) {
      value = value[0];
    }
    if (value === null || typeof value !== "object") {
      return undefined;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
};

export const fieldsAlong = (
  req: PayloadRequest,
  collection: string,
  path: string
): FlattenedField[] => {
  let fields = req.payload.collections[collection]?.config.flattenedFields ?? [];
  const found: FlattenedField[] = [];
  for (const part of segments(path)) {
    const field = fields.find((candidate) => candidate.name === part);
    if (!field) {
      break;
    }
    found.push(field);
    fields = "flattenedFields" in field ? field.flattenedFields : [];
  }
  return found;
};

export const fieldAt = (
  req: PayloadRequest,
  collection: string,
  path: string
): FlattenedField | undefined => fieldsAlong(req, collection, path)[segments(path).length - 1];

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
