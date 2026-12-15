import { TranslatorError } from "./TranslatorError.js";

type TraceEntry = { name: string; code?: string; message?: string };

const entryOf = (error: TranslatorError): TraceEntry => {
  const code = "code" in error && typeof error.code === "string" ? { code: error.code } : {};
  return { name: error.name, ...code, message: error.message };
};

/**
 * Our failures down the `cause` chain with their messages, which never carry vendor text, ending
 * with only the class name of the first foreign error, whose message may carry a key.
 */
export function traceOf(error: unknown): TraceEntry[] {
  if (!(error instanceof Error)) return [];
  if (!(error instanceof TranslatorError)) return [{ name: error.constructor.name }];
  return [entryOf(error), ...traceOf(error.cause)];
}
