import type { Payload } from "payload";
import type { DocFields } from "../../borders.js";
import { isRecord } from "../../borders.js";

/**
 * The state of a document with the values that the person cannot see can hold secrets of the site.
 * So the database gets each field encrypted with the secret of Payload. The names of the fields
 * stay readable: a next write adds its own fields to them. A field with no value yet, for example
 * a text in a new locale, is null.
 */
export const sealValues = (payload: Payload, values: DocFields): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      payload.encrypt(JSON.stringify(value ?? null)),
    ])
  );

/** Reads what `sealValues` wrote. Null: the secret of Payload is not the same any more. */
export function openValues(payload: Payload, sealed: unknown): DocFields | null {
  if (!isRecord(sealed)) return {};

  try {
    return Object.fromEntries(
      Object.entries(sealed).map(([name, value]) => [
        name,
        JSON.parse(payload.decrypt(String(value))),
      ])
    );
  } catch {
    return null;
  }
}
