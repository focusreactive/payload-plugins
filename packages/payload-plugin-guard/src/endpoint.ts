import {
  APIError,
  type CollectionSlug,
  type Endpoint,
  type GlobalSlug,
  type PayloadRequest,
} from "payload";

import { GuardError } from "./errors";
import { safeEqual } from "./helpers";
import { isRefusal, logRefusal, reasonOf, type Refusal, Refused } from "./log";
import {
  type Caller,
  caller,
  carriesSystemBrand,
  type HasSystemBrand,
  type System,
} from "./localApi";
import type { Gate } from "./predicates";
import { type Channel, type Principal, principalOf } from "./principal";
import { registry } from "./registry";

export type EndpointMethod = "get" | "post" | "put" | "patch" | "delete";
type BodyMethod = Exclude<EndpointMethod, "get">;
type GuardSlug = CollectionSlug | GlobalSlug;

export interface PublicHandlerArgs<I> {
  input: I;
  req: PayloadRequest;
  params: Record<string, string | undefined>;
  query: Record<string, unknown>;
}

export interface PanelHandlerArgs<I> extends PublicHandlerArgs<I> {
  caller: Caller;
  system: (reason: string) => System<GuardSlug>;
  principal: Extract<Principal, { kind: "panel" }>;
}

export interface MachineHandlerArgs<I> extends PublicHandlerArgs<I> {
  system: (reason: string) => System<GuardSlug>;
}

type Handler<A, R> = (args: A) => R | Promise<R>;

type InputOption<M extends EndpointMethod, I> = M extends BodyMethod
  ? { input: (raw: unknown) => I }
  : { input?: (raw: unknown) => I };

type KindOption<TCaps extends string, I, R> =
  | {
      kind: "panel";
      capability: TCaps;
      channels?: readonly Exclude<Channel, "none">[];
      handler: Handler<PanelHandlerArgs<I>, R>;
    }
  | {
      kind: "machine";
      secret: string | undefined;
      handler: Handler<MachineHandlerArgs<I>, R>;
    }
  | {
      kind: "public";
      handler: Handler<PublicHandlerArgs<I>, R>;
    };

type ReturnCheck<R> =
  HasSystemBrand<Awaited<R>> extends false
    ? unknown
    : { "system() results must go through project() before they are returned": never };

export type EndpointDefinition<TCaps extends string, M extends EndpointMethod, I, R> = {
  method: M;
  path: string;
  maxBodyBytes?: number;
} & InputOption<M, I> &
  KindOption<TCaps, I, R> &
  ReturnCheck<R>;

export interface EndpointOwner {
  name: string;
  capabilities: readonly string[];
  access: Record<string, Gate>;
  system: (req: PayloadRequest, reason: string) => System<GuardSlug>;
}

interface AnyDefinition {
  kind: "panel" | "machine" | "public";
  method: EndpointMethod;
  path: string;
  maxBodyBytes?: number;
  input?: (raw: unknown) => unknown;
  capability?: string;
  channels?: readonly Channel[];
  secret?: string;
  handler: (args: never) => unknown;
}

const DEFAULT_CHANNELS: readonly Channel[] = ["session"];
const CAPABILITIES_PATH = "/capabilities";
const BODY_METHODS: ReadonlySet<string> = new Set(["post", "put", "patch", "delete"]);
const DEFAULT_MAX_BODY_BYTES = 65_536;
const STATUS_TEXT: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  413: "Payload Too Large",
  415: "Unsupported Media Type",
  500: "Internal Server Error",
};

const reply = (status: number, message = STATUS_TEXT[status] ?? "Request failed") =>
  Response.json({ error: message }, { status });

const isJson = (contentType: string | null) =>
  contentType?.split(";")[0]?.trim().toLowerCase() === "application/json";

const readBody = async (req: PayloadRequest, maxBytes: number) => {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) {
    throw new GuardError(413, STATUS_TEXT[413] as string);
  }
  const reader = req.body?.getReader();
  if (!reader) {
    return "";
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    total += chunk.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new GuardError(413, STATUS_TEXT[413] as string);
    }
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks).toString("utf-8");
};

const parseInput = (definition: AnyDefinition, raw: unknown) => {
  try {
    return definition.input?.(raw);
  } catch (error) {
    if (error instanceof GuardError) {
      throw error;
    }
    throw new GuardError(400, "Invalid input");
  }
};

const readInput = async (req: PayloadRequest, definition: AnyDefinition) => {
  if (!definition.input) {
    return undefined;
  }
  if (!BODY_METHODS.has(definition.method)) {
    return parseInput(definition, req.query);
  }
  const text = await readBody(req, definition.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES);
  let raw: unknown;
  try {
    raw = text === "" ? undefined : JSON.parse(text);
  } catch {
    throw new GuardError(400, "Invalid JSON");
  }
  return parseInput(definition, raw);
};

const failure = async (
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
  return error instanceof GuardError ? reply(error.status, error.publicMessage) : reply(status);
};

const bearerToken = (req: PayloadRequest) => {
  const header = req.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
};

const refuse = (...args: ConstructorParameters<typeof Refused>): never => {
  throw new Refused(...args);
};

const panelPrincipal = async (req: PayloadRequest, channels: readonly Channel[]) => {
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

const authorize = async (
  req: PayloadRequest,
  owner: EndpointOwner,
  definition: AnyDefinition
): Promise<Principal | undefined> => {
  if (definition.kind === "machine") {
    return safeEqual(bearerToken(req), definition.secret ?? "") ? undefined : refuse(401, "secret");
  }
  if (definition.kind === "public") {
    return undefined;
  }
  const principal = await panelPrincipal(req, definition.channels ?? DEFAULT_CHANNELS);
  const allowed = await owner.access[definition.capability as string]?.({ req });
  return allowed === true ? principal : refuse(403, "capability");
};

const validate = (owner: EndpointOwner, definition: AnyDefinition) => {
  const problem = (message: string) =>
    new TypeError(`[guard] ${owner.name} endpoint ${definition.path}: ${message}`);
  if (!(definition.path.startsWith("/") && !definition.path.includes(".."))) {
    throw problem('path must start with "/" and cannot contain ".."');
  }
  if (!["panel", "machine", "public"].includes(definition.kind)) {
    throw problem('kind must be "panel", "machine" or "public"');
  }
  if (
    definition.kind === "panel" &&
    !owner.capabilities.includes(definition.capability as string)
  ) {
    throw problem(`capability "${definition.capability}" is not declared by the plugin`);
  }
  if (definition.method === "get" && definition.path === CAPABILITIES_PATH) {
    throw problem(`GET ${CAPABILITIES_PATH} is reserved for the guard's capability lookup`);
  }
  if (BODY_METHODS.has(definition.method) && typeof definition.input !== "function") {
    throw problem(`input is required for ${definition.method.toUpperCase()}`);
  }
};

export const buildEndpoint = (
  owner: EndpointOwner,
  definition: AnyDefinition
): Endpoint | undefined => {
  validate(owner, definition);
  if (definition.kind === "machine" && !definition.secret) {
    return undefined;
  }
  const path = `/${owner.name}${definition.path}`;
  const refusal = {
    plugin: owner.name,
    kind: definition.kind,
    endpoint: `${definition.method.toUpperCase()} ${path}`,
    ...(definition.capability ? { capability: definition.capability } : {}),
  };
  const handler = async (req: PayloadRequest) => {
    try {
      if (BODY_METHODS.has(definition.method) && !isJson(req.headers.get("content-type"))) {
        return reply(415);
      }
      const authorized = await authorize(req, owner, definition);
      const input = await readInput(req, definition);
      const base = {
        input,
        req,
        params: (req.routeParams ?? {}) as Record<string, string | undefined>,
        query: req.query,
      };
      const bound = (reason: string) => owner.system(req, reason);
      const args =
        definition.kind === "panel"
          ? { ...base, caller: caller(req), system: bound, principal: authorized }
          : definition.kind === "machine"
            ? { ...base, system: bound }
            : base;
      const result = await (definition.handler as (args: unknown) => unknown)(args);
      if (result instanceof Response) {
        return result;
      }
      if (carriesSystemBrand(result)) {
        throw new Error("a system() result was returned without project()");
      }
      return result === undefined ? new Response(null, { status: 204 }) : Response.json(result);
    } catch (error) {
      return await failure(req, error, refusal);
    }
  };
  registry.handlers.add(handler);
  return { method: definition.method, path, handler };
};

export const buildCapabilitiesEndpoint = (owner: EndpointOwner): Endpoint => {
  const path = `/${owner.name}${CAPABILITIES_PATH}`;
  const handler = async (req: PayloadRequest) => {
    try {
      await panelPrincipal(req, DEFAULT_CHANNELS);
      const held = await Promise.all(
        owner.capabilities.map(async (capability) => [
          capability,
          (await owner.access[capability]?.({ req })) === true,
        ])
      );
      return Response.json(Object.fromEntries(held), { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return await failure(req, error, {
        plugin: owner.name,
        kind: "panel",
        endpoint: `GET ${path}`,
      });
    }
  };
  registry.handlers.add(handler);
  return { method: "get", path, handler };
};
