import {
  GuardError,
  project,
  type Guard,
  type Principal,
} from "@focus-reactive/payload-plugin-guard";

import { isWorkflowError, type WorkflowErrorCode } from "./engine/errors.js";
import type { WorkflowsCapability } from "./plugin.js";
import { abortWorkflow, fireWorkflowAction, startWorkflow } from "./server/operations.js";
import { getWorkflowHistory, getWorkflowState } from "./server/queries.js";

const STATUS: Partial<Record<WorkflowErrorCode, number>> = {
  unauthorized: 401,
  "not-allowed": 403,
  conflict: 409,
  "already-running": 409,
  "instance-not-active": 409,
  "activity-not-active": 409,
  "not-callable": 409,
  "unknown-workflow": 404,
  "unknown-instance": 404,
  "unknown-subject": 404,
  "unknown-stage": 404,
  "unknown-activity": 404,
  "unknown-action": 404,
  "invalid-params": 400,
  // Caller-supplied start fields; a definition whose `set` writes a wrong type also lands here.
  "invalid-patch": 400,
};

export const statusOf = (code: WorkflowErrorCode): number => STATUS[code] ?? 500;

/** Longest name, id or action a request may send. */
const NAME_MAX = 256;
/** Most entries in a request's `fields` or `params`. */
const ENTRIES_MAX = 50;

const invalid = (): never => {
  throw new GuardError(400, "Invalid input");
};

const recordOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : invalid();

const name = (value: unknown): string => {
  const text = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  return typeof text === "string" && text.length > 0 && text.length <= NAME_MAX ? text : invalid();
};

const optional = <T>(value: unknown, parse: (value: unknown) => T): T | undefined =>
  value === undefined || value === null || value === "" ? undefined : parse(value);

const entries = (value: unknown): Record<string, unknown> => {
  const record = recordOf(value);
  return Object.keys(record).length <= ENTRIES_MAX ? record : invalid();
};

const count = (value: unknown): number => {
  const text = String(value);
  return /^\d{1,9}$/u.test(text) ? Number(text) : invalid();
};

/**
 * Answers with an operation's result. A workflow refusal answers with its status, its message and
 * its code; any other error is the guard's generic answer, so no host text leaks.
 */
const respond = async (run: () => Promise<unknown>): Promise<Response> => {
  try {
    return Response.json(
      project(await run(), (value) => value),
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (!isWorkflowError(error) || statusOf(error.code) === 500) {
      throw error;
    }
    return Response.json(
      { error: error.message, code: error.code },
      { status: statusOf(error.code) }
    );
  }
};

const CHANNELS = ["session", "api-key", "mcp"] as const;

/** Who an endpoint call acts as, and how it came in: the admin panel's session, else the API. */
const actingAs = (principal: Principal) => ({
  user: principal.kind === "anonymous" ? null : principal.user,
  via: principal.channel === "session" ? ("admin" as const) : ("api" as const),
});

/** The plugin's REST endpoints, under `/api/workflows/`. */
export const registerEndpoints = (guard: Guard<WorkflowsCapability>): void => {
  guard.endpoint({
    kind: "panel",
    capability: "view",
    channels: CHANNELS,
    method: "get",
    path: "/state",
    input: (raw) => {
      const query = recordOf(raw);
      return { collection: guard.slug(query.collection), id: name(query.id) };
    },
    handler: ({ input, principal, req }) =>
      respond(() => getWorkflowState(req.payload, { ...input, ...actingAs(principal), req })),
  });
  guard.endpoint({
    kind: "panel",
    capability: "view",
    channels: CHANNELS,
    method: "get",
    path: "/history",
    input: (raw) => {
      const query = recordOf(raw);
      return {
        instanceId: name(query.instanceId),
        before: optional(query.before, count),
        limit: optional(query.limit, count),
      };
    },
    handler: ({ input, principal, req }) =>
      respond(() => getWorkflowHistory(req.payload, { ...input, ...actingAs(principal), req })),
  });
  guard.endpoint({
    kind: "panel",
    capability: "start",
    channels: CHANNELS,
    method: "post",
    path: "/start",
    input: (raw) => {
      const body = recordOf(raw);
      return {
        workflow: name(body.workflow),
        collection: guard.slug(body.collection),
        id: name(body.id),
        fields: optional(body.fields, entries),
      };
    },
    handler: ({ input, principal, req }) =>
      respond(() => startWorkflow(req.payload, { ...input, ...actingAs(principal), req })),
  });
  guard.endpoint({
    kind: "panel",
    capability: "fire",
    channels: CHANNELS,
    method: "post",
    path: "/fire",
    input: (raw) => {
      const body = recordOf(raw);
      return {
        instanceId: name(body.instanceId),
        activity: optional(body.activity, name),
        action: name(body.action),
        params: optional(body.params, entries),
      };
    },
    handler: ({ input, principal, req }) =>
      respond(() => fireWorkflowAction(req.payload, { ...input, ...actingAs(principal), req })),
  });
  guard.endpoint({
    kind: "panel",
    capability: "abort",
    channels: CHANNELS,
    method: "post",
    path: "/abort",
    input: (raw) => {
      const body = recordOf(raw);
      const reason = optional(body.reason, (value) =>
        typeof value === "string" ? value : invalid()
      );
      return { instanceId: name(body.instanceId), reason };
    },
    handler: ({ input, principal, req }) =>
      respond(() => abortWorkflow(req.payload, { ...input, ...actingAs(principal), req })),
  });
};
