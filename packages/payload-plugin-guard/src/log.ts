import { type AfterErrorHook, APIError, type PayloadRequest } from "payload";

import { GuardError } from "./errors";
import { type Principal, principalOf } from "./principal";
import { registry } from "./registry";

type RefusalReason =
  | "anonymous"
  | "foreign"
  | "channel"
  | "capability"
  | "secret"
  | "access"
  | "policy";

export interface Refusal {
  plugin?: string;
  status: number;
  reason: RefusalReason;
  kind?: string;
  endpoint?: string;
  capability?: string;
  hook?: string;
}

export interface RefusalEvent {
  readonly status: number;
  readonly plugin?: string;
  readonly method: string;
  readonly path: string;
  readonly principal: Principal["kind"];
  readonly channel: Principal["channel"];
  readonly reason: RefusalReason;
  readonly capability?: string;
}

export type RefusalListener = (event: RefusalEvent) => void | Promise<void>;

export class Refused extends GuardError {
  readonly reason: RefusalReason;

  constructor(status: 401 | 403, reason: RefusalReason) {
    super(status, status === 401 ? "Unauthorized" : "Forbidden");
    this.reason = reason;
  }
}

const REFUSAL_STATUSES: ReadonlySet<number> = new Set([401, 403]);

export const isRefusal = (error: unknown): error is APIError =>
  error instanceof APIError && REFUSAL_STATUSES.has(error.status);

export const reasonOf = (error: unknown): RefusalReason =>
  error instanceof Refused ? error.reason : "access";

const describe = (principal: Principal | undefined) =>
  principal?.kind === "panel" || principal?.kind === "foreign"
    ? {
        kind: principal.kind,
        channel: principal.channel,
        user: { collection: principal.user.collection, id: principal.user.id },
      }
    : principal;

const tell = (req: PayloadRequest, refusal: Refusal, principal: Principal | undefined) => {
  const listener = registry.applied.get(req.payload.config)?.onRefusal;
  if (!listener) {
    return;
  }
  const event: RefusalEvent = Object.freeze({
    status: refusal.status,
    ...(refusal.plugin ? { plugin: refusal.plugin } : {}),
    method: req.method ?? "",
    path: req.pathname,
    principal: principal?.kind ?? "anonymous",
    channel: principal?.channel ?? "none",
    reason: refusal.reason,
    ...(refusal.capability ? { capability: refusal.capability } : {}),
  });
  const heard = async () => {
    try {
      await listener(event);
    } catch (error) {
      req.payload.logger.error({ err: error }, "[guard] the onRefusal listener failed");
    }
  };
  void heard();
};

const reported = new WeakSet<object>();

const refuserOf = (refusal: Refusal) =>
  refusal.plugin ??
  (refusal.reason === "policy" ? "the access policy" : "a project route or action");

export const logRefusal = async (req: PayloadRequest, refusal: Refusal, error: object) => {
  if (reported.has(error)) {
    return;
  }
  reported.add(error);
  const principal = await principalOf(req).catch(() => undefined);
  req.payload.logger.warn(
    { guard: { ...refusal, principal: describe(principal) } },
    `[guard] ${refuserOf(refusal)} refused a request with ${refusal.status}`
  );
  tell(req, refusal, principal);
};

// Payload answers these itself, and the admin panel causes session and anonymous ones routinely, so only API-key callers are heard.
export const logPolicyRefusal: AfterErrorHook = async ({ error, req }) => {
  if (!isRefusal(error)) {
    return;
  }
  const principal = await principalOf(req).catch(() => undefined);
  if (principal?.channel === "api-key") {
    await logRefusal(req, { status: error.status, reason: "policy" }, error);
  }
};
