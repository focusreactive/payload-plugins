import { APIError, type PayloadRequest } from "payload";

import { GuardError } from "./errors";
import { safeEqual } from "./helpers";
import { carriesSystemBrand } from "./localApi";
import { isRefusal, logRefusal, reasonOf, type Refusal, Refused } from "./log";
import { type Channel, principalOf } from "./principal";

export const DEFAULT_CHANNELS: readonly Channel[] = ["session"];
export const DEFAULT_MAX_BODY_BYTES = 65_536;
const STATUS_TEXT: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  413: "Payload Too Large",
  415: "Unsupported Media Type",
  500: "Internal Server Error",
};

export const statusText = (status: number) => STATUS_TEXT[status] ?? "Request failed";

export const reply = (status: number, message = statusText(status)) =>
  Response.json({ error: message }, { status });

export const isJson = (contentType: string | null) =>
  contentType?.split(";")[0]?.trim().toLowerCase() === "application/json";

const tooLarge = () => new GuardError(413, statusText(413));

export const readBody = async (
  source: { headers: Headers; body?: ReadableStream<Uint8Array> | null },
  maxBytes: number
) => {
  if (Number(source.headers.get("content-length") ?? 0) > maxBytes) {
    throw tooLarge();
  }
  const reader = source.body?.getReader();
  if (!reader) {
    return "";
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    total += chunk.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks).toString("utf-8");
};

export const parseJson = (text: string): unknown => {
  try {
    return text === "" ? undefined : JSON.parse(text);
  } catch {
    throw new GuardError(400, "Invalid JSON");
  }
};

export const parseWith = <I>(parser: ((raw: unknown) => I) | undefined, raw: unknown) => {
  try {
    return parser?.(raw);
  } catch (error) {
    if (error instanceof GuardError) {
      throw error;
    }
    throw new GuardError(400, "Invalid input");
  }
};

export const refuse = (...args: ConstructorParameters<typeof Refused>): never => {
  throw new Refused(...args);
};

export const bearerToken = (headers: Headers) => {
  const header = headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
};

export const MIN_SECRET_LENGTH = 16;

export const requireSecret = (presented: string | null | undefined, secret: string) => {
  if (!safeEqual(presented ?? "", secret)) {
    refuse(401, "secret");
  }
};

export const panelPrincipal = async (req: PayloadRequest, channels: readonly Channel[]) => {
  const principal = await principalOf(req);
  if (principal.kind === "anonymous") {
    return refuse(401, "anonymous");
  }
  if (principal.kind === "foreign") {
    return refuse(403, "foreign");
  }
  if (!channels.includes(principal.channel)) {
    return refuse(403, "channel");
  }
  return principal;
};

export const assertUnbranded = (result: unknown) => {
  if (carriesSystemBrand(result)) {
    throw new Error("a system() result was returned without project()");
  }
};

export const respond = (result: unknown) => {
  if (result instanceof Response) {
    return result;
  }
  assertUnbranded(result);
  return result === undefined ? new Response(null, { status: 204 }) : Response.json(result);
};

export const publicFailure = async (
  req: PayloadRequest,
  error: unknown,
  refusal: Omit<Refusal, "status" | "reason">
) => {
  if (isRefusal(error)) {
    await logRefusal(req, { ...refusal, status: error.status, reason: reasonOf(error) });
  }
  const status =
    error instanceof APIError && error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) {
    req.payload.logger.error({ err: error }, `[guard] ${req.method} ${req.pathname} failed`);
  }
  return error instanceof GuardError
    ? { status: error.status, error: error.publicMessage }
    : { status, error: statusText(status) };
};
