import {
  type CollectionSlug,
  createLocalReq,
  getPayload,
  type GlobalSlug,
  type PayloadRequest,
  type SanitizedConfig,
} from "payload";

import { assertBooted } from "./boot";
import type { Handler, ReturnCheck } from "./endpoint";
import { GuardError } from "./errors";
import { type Caller, caller, type System, system } from "./localApi";
import { type Gate, kindOf } from "./predicates";
import type { Channel, Principal } from "./principal";
import {
  assertUnbranded,
  bearerToken,
  DEFAULT_CHANNELS,
  DEFAULT_MAX_BODY_BYTES,
  isJson,
  panelPrincipal,
  parseJson,
  parseWith,
  publicFailure,
  readBody,
  refuse,
  reply,
  requireSecret,
  respond,
  statusText,
} from "./request";

type GuardSlug = CollectionSlug | GlobalSlug;
type RouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type BodyMethod = Exclude<RouteMethod, "GET">;
type ConfigInput = SanitizedConfig | Promise<SanitizedConfig>;
type ProjectSystem = <const S extends GuardSlug>(reason: string, slugs: readonly S[]) => System<S>;
type HeadersSource = () => Iterable<[string, string]> | Promise<Iterable<[string, string]>>;

export interface ProjectHandlerArgs<I> {
  input: I;
  caller: Caller;
  system: ProjectSystem;
}

export interface ProjectPanelArgs<I> extends ProjectHandlerArgs<I> {
  principal: Extract<Principal, { kind: "panel" }>;
}

interface RouteExtra {
  request: Request;
  params: Record<string, string | string[] | undefined>;
}

type KindOption<I, R, Extra, Token> =
  | {
      kind: "panel";
      gate: Gate;
      channels?: readonly Exclude<Channel, "none">[];
      handler: Handler<ProjectPanelArgs<I> & Extra, R>;
    }
  | ({
      kind: "machine";
      secret: string | undefined;
      handler: Handler<ProjectHandlerArgs<I> & Extra, R>;
    } & Token)
  | {
      kind: "gated";
      gate: Gate;
      handler: Handler<ProjectHandlerArgs<I> & Extra, R>;
    }
  | {
      kind: "public";
      handler: Handler<ProjectHandlerArgs<I> & Extra, R>;
    };

type RouteInput<M extends RouteMethod, I> = M extends BodyMethod
  ? { input: (raw: unknown) => I }
  : { input?: (raw: unknown) => I };

export type RouteDefinition<M extends RouteMethod, I, R> = {
  config: ConfigInput;
  method: M;
  maxBodyBytes?: number;
} & RouteInput<M, I> &
  KindOption<I, R, RouteExtra, { token?: (request: Request) => string | null | undefined }> &
  ReturnCheck<R>;

export type ActionDefinition<I, R> = {
  config: ConfigInput;
  name: string;
  headers: HeadersSource;
  input: (raw: unknown) => I;
  maxInputBytes?: number;
} & KindOption<I, R, unknown, unknown> &
  ReturnCheck<R>;

type ActionResult<R> =
  | { ok: true; data: Awaited<R> }
  | { ok: false; status: number; error: string };

interface AnyDefinition {
  config: ConfigInput;
  kind: "panel" | "gated" | "machine" | "public";
  input?: (raw: unknown) => unknown;
  gate?: Gate;
  channels?: readonly Channel[];
  secret?: string;
  handler: (args: never) => unknown;
}

const BODY_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const validate = (label: string, definition: AnyDefinition, needsInput: boolean) => {
  const problem = (message: string) => new TypeError(`[guard] ${label}: ${message}`);
  if (!["panel", "gated", "machine", "public"].includes(definition.kind)) {
    throw problem('kind must be "panel", "gated", "machine" or "public"');
  }
  if (
    (definition.kind === "panel" || definition.kind === "gated") &&
    kindOf(definition.gate) !== "gate"
  ) {
    throw problem(
      `a ${definition.kind} kind needs a gate, such as one from the access policy file`
    );
  }
  if (needsInput && typeof definition.input !== "function") {
    throw problem("input is required");
  }
};

const localRequest = async (
  config: ConfigInput,
  headers: Headers,
  url?: string,
  method = "POST"
) => {
  const payload = await getPayload({ config: await config });
  assertBooted(payload.config, "route() and action()");
  return await createLocalReq(
    { req: { headers, method, ...(url && { url }) } as Partial<PayloadRequest> },
    payload
  );
};

const failureOf = async (
  req: PayloadRequest | undefined,
  error: unknown,
  refusal: { kind: AnyDefinition["kind"]; endpoint: string }
) => {
  if (req) {
    return await publicFailure(req, error, refusal);
  }
  console.error(`[guard] ${refusal.endpoint} could not start`, error);
  return { status: 500, error: statusText(500) };
};

const authorize = async (
  req: PayloadRequest,
  definition: AnyDefinition,
  presentedSecret: () => string | null | undefined
) => {
  if (definition.kind === "machine") {
    if (!definition.secret) {
      throw new GuardError(404, "Not Found");
    }
    requireSecret(presentedSecret(), definition.secret);
    return undefined;
  }
  req.user = (await req.payload.auth({ headers: req.headers })).user;
  if (definition.kind === "public") {
    return undefined;
  }
  if (definition.kind === "gated") {
    if ((await definition.gate?.({ req })) === true) {
      return undefined;
    }
    return req.user ? refuse(403, "policy") : refuse(401, "anonymous");
  }
  const principal = await panelPrincipal(req, definition.channels ?? DEFAULT_CHANNELS);
  return (await definition.gate?.({ req })) === true ? principal : refuse(403, "capability");
};

const argsOf = (
  req: PayloadRequest,
  definition: AnyDefinition,
  principal: Principal | undefined,
  input: unknown
) => {
  const bound: ProjectSystem = (reason, slugs) => system(req, reason, slugs);
  const base = { input, caller: caller(req), system: bound };
  return definition.kind === "panel" ? { ...base, principal } : base;
};

// Next ends a request early (redirect(), notFound(), dynamic rendering) by throwing an error with a digest.
const isNextSignal = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  typeof (error as { digest?: unknown }).digest === "string";

export const route = <const M extends RouteMethod, I = unknown, R = unknown>(
  typed: RouteDefinition<M, I, R>
) => {
  const definition = typed as unknown as AnyDefinition & {
    method: RouteMethod;
    maxBodyBytes?: number;
    token?: (request: Request) => string | null | undefined;
  };
  validate(`route ${definition.method}`, definition, BODY_METHODS.has(definition.method));
  const hasBody = BODY_METHODS.has(definition.method);
  return async (
    request: Request,
    context?: { params?: Promise<Record<string, string | string[] | undefined>> }
  ): Promise<Response> => {
    let req: PayloadRequest | undefined;
    try {
      req = await localRequest(definition.config, request.headers, request.url, request.method);
      if (
        request.method !== definition.method &&
        !(definition.method === "GET" && request.method === "HEAD")
      ) {
        return reply(405);
      }
      if (hasBody && !isJson(request.headers.get("content-type"))) {
        return reply(415);
      }
      const principal = await authorize(req, definition, () =>
        definition.token ? definition.token(request) : bearerToken(request.headers)
      );
      const raw = hasBody
        ? parseJson(await readBody(request, definition.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES))
        : Object.fromEntries(new URL(request.url).searchParams);
      const input = parseWith(definition.input, raw);
      const params = (await context?.params) ?? {};
      const args = { ...argsOf(req, definition, principal, input), request, params };
      return respond(await (definition.handler as (args: unknown) => unknown)(args));
    } catch (error) {
      if (isNextSignal(error)) {
        throw error;
      }
      const failed = await failureOf(req, error, {
        kind: definition.kind,
        endpoint: `${definition.method} ${new URL(request.url).pathname}`,
      });
      return reply(failed.status, failed.error);
    }
  };
};

const byteSizeOf = (raw: unknown) => {
  if (raw instanceof FormData) {
    let total = 0;
    for (const [key, value] of raw) {
      total +=
        Buffer.byteLength(key) +
        (typeof value === "string" ? Buffer.byteLength(value) : value.size);
    }
    return total;
  }
  try {
    return Buffer.byteLength(JSON.stringify(raw) ?? "");
  } catch {
    throw new GuardError(400, "Invalid input");
  }
};

export const action = <I = unknown, R = unknown>(typed: ActionDefinition<I, R>) => {
  const definition = typed as unknown as AnyDefinition & {
    name: string;
    headers: HeadersSource;
    maxInputBytes?: number;
  };
  validate(`action ${definition.name}`, definition, true);
  return async (raw?: unknown): Promise<ActionResult<R>> => {
    let req: PayloadRequest | undefined;
    try {
      const headers = new Headers([...(await definition.headers())]);
      req = await localRequest(definition.config, headers);
      const principal = await authorize(req, definition, () => bearerToken(headers));
      if (byteSizeOf(raw) > (definition.maxInputBytes ?? DEFAULT_MAX_BODY_BYTES)) {
        throw new GuardError(413, "Payload Too Large");
      }
      const input = parseWith(definition.input, raw);
      const data = await (definition.handler as (args: unknown) => unknown)(
        argsOf(req, definition, principal, input)
      );
      assertUnbranded(data);
      return { ok: true, data: data as Awaited<R> };
    } catch (error) {
      if (isNextSignal(error)) {
        throw error;
      }
      return {
        ok: false,
        ...(await failureOf(req, error, {
          kind: definition.kind,
          endpoint: `action ${definition.name}`,
        })),
      };
    }
  };
};
