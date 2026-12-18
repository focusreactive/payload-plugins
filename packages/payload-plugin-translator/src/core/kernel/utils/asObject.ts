import { isObject } from "./isObject";

export function asObject(value: unknown): Record<string, unknown> {
  return isObject(value) ? value : {};
}
