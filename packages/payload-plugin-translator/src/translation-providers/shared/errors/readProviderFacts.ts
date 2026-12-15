import { isObject } from "../../../core/kernel/utils/isObject.js";
import type { ProviderFacts } from "../../../core/errors/ProviderFacts.types.js";

const REQUEST_ID_HEADER = "x-request-id";
const TIMEOUT_NAMES = new Set(["APIConnectionTimeoutError", "AbortError"]);
const TIMEOUT_CODES = new Set(["ETIMEDOUT", "ECONNABORTED"]);

const requestIdIn = (headers: unknown): unknown => {
  if (headers instanceof Headers) return headers.get(REQUEST_ID_HEADER);
  return isObject(headers) ? headers[REQUEST_ID_HEADER] : undefined;
};

const hasTimeoutShape = (error: Record<string, unknown>): boolean => {
  return (
    TIMEOUT_NAMES.has(String(error.name)) ||
    TIMEOUT_NAMES.has(String(error.constructor?.name)) ||
    TIMEOUT_CODES.has(String(error.code))
  );
};

export function readProviderFacts(error: unknown): ProviderFacts {
  try {
    if (!isObject(error)) return {};

    const requestId = error.request_id ?? requestIdIn(error.headers);

    return {
      ...(typeof error.status === "number" ? { status: error.status } : {}),
      ...(typeof requestId === "string" ? { requestId } : {}),
      ...(hasTimeoutShape(error) ? { timedOut: true as const } : {}),
    };
  } catch {
    return {};
  }
}
