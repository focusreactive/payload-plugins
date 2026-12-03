import {
  type CollectionSlug,
  createLocalReq,
  getPayload,
  type GlobalSlug,
  type Payload,
  type PayloadRequest,
  type SanitizedConfig,
} from "payload";

import type { Handler, ReturnCheck } from "./endpoint";
import { GuardError } from "./errors";
import { type Caller, caller, type System, system } from "./localApi";
import { type Gate, kindOf } from "./predicates";
import type { Channel, Principal } from "./principal";
import { registry } from "./registry";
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
} from "./request";

type GuardSlug = CollectionSlug | GlobalSlug;
type RouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type BodyMethod = Exclude<RouteMethod, "GET">;
type ConfigInput = SanitizedConfig | Promise<SanitizedConfig>;
type ProjectSystem = <const S extends GuardSlug>(reason: string, slugs: readonly S[]) => System<S>;
type HeadersSource = () => Iterable<[string, string]> | Promise<Iterable<[string, string]>>;

export interface ProjectPublicArgs<I> {
  input: I;
  caller: Caller;
}

export interface ProjectPanelArgs<I> extends ProjectPublicArgs<I> {
  principal: Extract<Principal, { kind: "panel" }>;
  system: ProjectSystem;
}

export interface ProjectMachineArgs<I> extends ProjectPublicArgs<I> {
  system: ProjectSystem;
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
      handler: Handler<ProjectMachineArgs<I> & Extra, R>;
    } & Token)
  | {
      kind: "public";
      handler: Handler<ProjectPublicArgs<I> & Extra, R>;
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
  kind: "panel" | "machine" | "public";
  input?: (raw: unknown) => unknown;
  gate?: Gate;
  channels?: readonly Channel[];
  secret?: string;
  handler: (args: never) => unknown;
}

const BODY_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const validate = (label: string, definition: AnyDefinition, needsInput: boolean) => {
  const problem = (message: string) => new TypeError(`[guard] ${label}: ${message}`);
  if (!["panel", "machine", "public"].includes(definition.kind)) {
    throw problem('kind must be "panel", "machine" or "public"');
  }
  if (definition.kind === "panel" && kindOf(definition.gate) !== "gate") {
    throw problem("a panel kind needs a gate, such as one from the access policy file");
  }
  if (needsInput && typeof definition.input !== "function") {
    throw problem("input is required");
  }
};

const payloadOf = async (config: ConfigInput): Promise<Payload> => {
  const payload = await getPayload({ config: await config });
  if (!registry.applied.has(payload.config)) {
    throw new Error("[guard] route() and action() need a config passed through withAccessPolicy()");
  }
  return payload;
};

const localRequest = (payload: Payload, headers: Headers, url?: string, method = "POST") =>
  createLocalReq(
    { req: { headers, method, ...(url && { url }) } as Partial<PayloadRequest> },
    payload
  );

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
  const principal = await panelPrincipal(req, definition.channels ?? DEFAULT_CHANNELS);
  return (await definition.gate?.({ req })) === true ? principal : refuse(403, "capability");
};

const argsOf = (
  req: PayloadRequest,
  definition: AnyDefinition,
  principal: Principal | undefined,
  input: unknown
) => {
  const base = { input, caller: caller(req) };
  const bound: ProjectSystem = (reason, slugs) => system(req, reason, slugs);
  if (definition.kind === "panel") {
    return { ...base, principal, system: bound };
  }
  return definition.kind === "machine" ? { ...base, system: bound } : base;
};

// Next ends a request early (redirect(), notFound(), dynamic rendering) by throwing an error with a digest.
const isNextSignal = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  typeof (error as { digest?: unknown }).digest === "string";

export const route = <const M extends RouteMethod, I = unknown, R = unknown>(
  definition: RouteDefinition<M, I, R>
) => {
  const any = definition as unknown as AnyDefinition & {
    method: RouteMethod;
    maxBodyBytes?: number;
    token?: (request: Request) => string | null | undefined;
  };
  validate(`route ${any.method}`, any, BODY_METHODS.has(any.method));
  const hasBody = BODY_METHODS.has(any.method);
  return async (
    request: Request,
    context?: { params?: Promise<Record<string, string | string[] | undefined>> }
  ): Promise<Response> => {
    const payload = await payloadOf(any.config);
    const req = await localRequest(payload, request.headers, request.url, request.method);
    try {
      if (request.method !== any.method && !(any.method === "GET" && request.method === "HEAD")) {
        return reply(405);
      }
      if (hasBody && !isJson(request.headers.get("content-type"))) {
        return reply(415);
      }
      const principal = await authorize(req, any, () =>
        any.token ? any.token(request) : bearerToken(request.headers)
      );
      const raw = hasBody
        ? parseJson(await readBody(request, any.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES))
        : Object.fromEntries(new URL(request.url).searchParams);
      const input = parseWith(any.input, raw);
      const params = (await context?.params) ?? {};
      const args = { ...argsOf(req, any, principal, input), request, params };
      return respond(await (any.handler as (args: unknown) => unknown)(args));
    } catch (error) {
      if (isNextSignal(error)) {
        throw error;
      }
      const failed = await publicFailure(req, error, {
        kind: any.kind,
        endpoint: `${any.method} ${req.pathname}`,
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

export const action = <I = unknown, R = unknown>(definition: ActionDefinition<I, R>) => {
  const any = definition as unknown as AnyDefinition & {
    name: string;
    headers: HeadersSource;
    maxInputBytes?: number;
  };
  validate(`action ${any.name}`, any, true);
  return async (raw?: unknown): Promise<ActionResult<R>> => {
    const payload = await payloadOf(any.config);
    const headers = new Headers([...(await any.headers())]);
    const req = await localRequest(payload, headers);
    try {
      const principal = await authorize(req, any, () => bearerToken(headers));
      if (byteSizeOf(raw) > (any.maxInputBytes ?? DEFAULT_MAX_BODY_BYTES)) {
        throw new GuardError(413, "Payload Too Large");
      }
      const input = parseWith(any.input, raw);
      const data = await (any.handler as (args: unknown) => unknown)(
        argsOf(req, any, principal, input)
      );
      assertUnbranded(data);
      return { ok: true, data: data as Awaited<R> };
    } catch (error) {
      if (isNextSignal(error)) {
        throw error;
      }
      return {
        ok: false,
        ...(await publicFailure(req, error, { kind: any.kind, endpoint: `action ${any.name}` })),
      };
    }
  };
};
