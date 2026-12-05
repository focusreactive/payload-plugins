import { isObject } from "./isObject.js";

export function asObject(value: unknown): Record<string, unknown> {
  return isObject(value) ? value : {};
}
