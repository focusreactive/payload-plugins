type Doc = Record<string, unknown>;

/** A copy of the document with the value at the path. */
export const setNestedValue = (doc: Doc, path: string, value: unknown): Doc => {
  const [name = path, ...rest] = path.split(".");
  return {
    ...doc,
    [name]:
      rest.length > 0 ? setNestedValue((doc[name] ?? {}) as Doc, rest.join("."), value) : value,
  };
};
