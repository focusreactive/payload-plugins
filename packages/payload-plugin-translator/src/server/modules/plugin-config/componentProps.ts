import { TranslatorConfigError } from "../../../core/errors/index.js";
import { isObject } from "../../../core/kernel/utils/isObject.js";

type Where = { readonly target: string; readonly slot: string };

const PRIMITIVES: ReadonlySet<string> = new Set(["string", "number", "boolean", "undefined"]);

const isPrimitive = (value: unknown): boolean => {
  return value === null || PRIMITIVES.has(typeof value);
};

const refuse = (where: Where, key: string, why: string): never => {
  throw new TranslatorConfigError(
    `payload-plugin-translator: the props of the component "${where.target}" in the slot ` +
      `"${where.slot}" hold ${why} at "${key}". Props cross from the server to the browser, so they ` +
      "are data only: strings, numbers, booleans, null, undefined, arrays and plain objects. Pass " +
      "data and let the target call a route."
  );
};

const describe = (value: unknown): string => {
  if (typeof value === "function") return "a function";
  if (typeof value === "symbol") return "a symbol";
  if (typeof value === "bigint") return "a bigint";
  return "a value that is not plain data";
};

function walk(value: unknown, key: string, ancestors: Set<object>, where: Where): void {
  if (isPrimitive(value)) return;
  if (!isObject(value)) return refuse(where, key, describe(value));
  if (ancestors.has(value)) return refuse(where, key, "a cycle");

  const isArray = Array.isArray(value);
  if (!isArray && Object.getPrototypeOf(value) !== Object.prototype) {
    return refuse(where, key, "an object that is not a plain one");
  }
  ancestors.add(value);
  if (isArray) {
    value.forEach((item: unknown, index) => walk(item, `${key}[${index}]`, ancestors, where));
  } else {
    for (const name of Object.keys(value)) {
      walk(value[name], `${key}.${name}`, ancestors, where);
    }
  }
  ancestors.delete(value);
}

/**
 * A JavaScript host is not held by the `props` type, so the value is checked at boot; a cycle is
 * named here instead of overflowing the stack in `stableFingerprint`.
 */
export function refuseProps(props: unknown, where: Where): void {
  walk(props, "props", new Set(), where);
}

const encodeNumber = (value: number): string => {
  return Object.is(value, -0) ? "#-0" : `#${value}`;
};

/**
 * Unlike `JSON.stringify`, tells `NaN`, `Infinity`, `-0` and `undefined` apart from `null`, `0`
 * and a missing key.
 */
export function stableFingerprint(value: unknown): string {
  if (value === undefined) return "u";
  if (value === null) return "n";
  if (typeof value === "number") return encodeNumber(value);
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${Array.from(value, stableFingerprint).join(",")}]`;
  const record = value as Record<string, unknown>;
  const members = Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableFingerprint(record[key])}`);
  return `{${members.join(",")}}`;
}
