import type { CollectionSlug, Endpoint, GlobalSlug, PayloadRequest } from "payload";

import { assertBooted } from "./boot";
import { type Caller, caller, type HasSystemBrand, type System } from "./localApi";
import type { Refusal } from "./log";
import type { Gate } from "./predicates";
import type { Channel, Principal } from "./principal";
import { registry } from "./registry";
import {
  DEFAULT_CHANNELS,
  DEFAULT_MAX_BODY_BYTES,
  panelPrincipal,
  parseJson,
  parseWith,
  publicFailure,
  readBody,
  refuse,
  reply,
  MIN_SECRET_LENGTH,
  requireSecret,
  respond,
  bearerToken,
  isJson,
} from "./request";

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

export type Handler<A, R> = (args: A) => R | Promise<R>;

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

export type ReturnCheck<R> =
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

const CAPABILITIES_PATH = "/capabilities";
const BODY_METHODS: ReadonlySet<string> = new Set(["post", "put", "patch", "delete"]);

const readInput = async (req: PayloadRequest, definition: AnyDefinition) => {
  if (!definition.input) {
    return undefined;
  }
  if (!BODY_METHODS.has(definition.method)) {
    return parseWith(definition.input, req.query);
  }
  const text = await readBody(req, definition.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES);
  return parseWith(definition.input, parseJson(text));
};

const failure = async (
  req: PayloadRequest,
  error: unknown,
  refusal: Omit<Refusal, "status" | "reason">
) => {
  const { status, error: message } = await publicFailure(req, error, refusal);
  return reply(status, message);
};

const authorize = async (
  req: PayloadRequest,
  owner: EndpointOwner,
  definition: AnyDefinition
): Promise<Principal | undefined> => {
  if (definition.kind === "machine") {
    requireSecret(bearerToken(req.headers), definition.secret ?? "");
    return undefined;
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
  if (definition.secret && definition.secret.length < MIN_SECRET_LENGTH) {
    throw problem(`secret must be at least ${MIN_SECRET_LENGTH} characters`);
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
      assertBooted(req.payload.config, `the endpoint ${path}`);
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
      return respond(await (definition.handler as (args: unknown) => unknown)(args));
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
      assertBooted(req.payload.config, `the endpoint ${path}`);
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
