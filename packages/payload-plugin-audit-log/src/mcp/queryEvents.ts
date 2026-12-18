import {
  fenceUntrusted,
  GuardError,
  type PanelHandlerArgs,
  UNTRUSTED_NOTICE,
} from "@focus-reactive/payload-plugin-guard";
import type { Where } from "payload";
import {
  AUDIT_ACTIONS,
  MAX_WHERE_PATHS,
  MCP_DEFAULT_LIMIT,
  MCP_DEFAULT_RANGE_DAYS,
  MCP_MAX_CHANGES,
  MCP_MAX_LIMIT,
  MCP_MAX_RANGE_DAYS,
} from "../constants";
import { recordAuditEvent } from "../core/writeEvent";
import { createPageReader } from "../export/exportEndpoint";
import type { ResolvedOptions } from "../options";
import type { AuditAction } from "../types";
import { isRecord } from "../utils/isRecord";
import { whereFieldPaths } from "../utils/whereFieldPaths";

export const MAX_FILTER_LENGTH = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface QueryEventsInput {
  from: string;
  to: string;
  collection?: string;
  userId?: string;
  action?: AuditAction;
  limit: number;
  after?: Cursor;
}

interface Cursor {
  id: number | string;
  occurredAt: string;
}

type EventRow = Record<string, unknown>;

const optionalText = (value: unknown, name: string): string | undefined => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (typeof value !== "string" || value.length > MAX_FILTER_LENGTH) {
    throw new GuardError(400, `${name} must be text of at most ${MAX_FILTER_LENGTH} characters`);
  }
  return value;
};

const timeOf = (value: unknown, name: string): number | undefined => {
  const text = optionalText(value, name);
  if (text === undefined) {
    return undefined;
  }
  const time = Date.parse(text);
  if (Number.isNaN(time)) {
    throw new GuardError(400, `${name} must be an ISO date`);
  }
  return time;
};

const limitOf = (value: unknown): number => {
  if (value === undefined || value === null) {
    return MCP_DEFAULT_LIMIT;
  }
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > MCP_MAX_LIMIT) {
    throw new GuardError(400, `limit must be a whole number from 1 to ${MCP_MAX_LIMIT}`);
  }
  return value as number;
};

const actionOf = (value: unknown): AuditAction | undefined => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (!AUDIT_ACTIONS.includes(value as AuditAction)) {
    throw new GuardError(400, "action is not a known audit action");
  }
  return value as AuditAction;
};

const encodeCursor = ({ id, occurredAt }: EventRow): string =>
  Buffer.from(JSON.stringify([occurredAt, id])).toString("base64url");

const nextCursorOf = (rows: EventRow[]) => {
  const last = rows.at(-1);
  return last ? encodeCursor(last) : undefined;
};

const decodeCursor = (text: string): unknown[] => {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(text, "base64url").toString());
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const cursorOf = (value: unknown): Cursor | undefined => {
  const text = optionalText(value, "cursor");
  if (text === undefined) {
    return undefined;
  }
  const [occurredAt, id] = decodeCursor(text);
  if (
    typeof occurredAt !== "string" ||
    Number.isNaN(Date.parse(occurredAt)) ||
    (typeof id !== "string" && typeof id !== "number")
  ) {
    throw new GuardError(400, "cursor must be the nextCursor of an earlier answer");
  }
  return { occurredAt, id };
};

export const parseQueryEventsInput = (raw: unknown): QueryEventsInput => {
  const query = isRecord(raw) ? raw : {};
  const to = timeOf(query.to, "to") ?? Date.now();
  const from = timeOf(query.from, "from") ?? to - MCP_DEFAULT_RANGE_DAYS * DAY_MS;
  if (from > to) {
    throw new GuardError(400, "from must not be after to");
  }
  if (to - from > MCP_MAX_RANGE_DAYS * DAY_MS) {
    throw new GuardError(400, `The time range is at most ${MCP_MAX_RANGE_DAYS} days`);
  }
  return {
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    collection: optionalText(query.collection, "collection"),
    userId: optionalText(query.userId, "userId"),
    action: actionOf(query.action),
    limit: limitOf(query.limit),
    after: cursorOf(query.cursor),
  };
};

const whereOf = ({ from, to, collection, userId, action }: QueryEventsInput): Where => ({
  and: [
    { occurredAt: { greater_than_equal: from } },
    { occurredAt: { less_than_equal: to } },
    ...(collection ? [{ "target.slug": { equals: collection } }] : []),
    ...(userId ? [{ "actor.docId": { equals: userId } }] : []),
    ...(action ? [{ action: { equals: action } }] : []),
  ],
});

const fence = (value: unknown) => (typeof value === "string" ? fenceUntrusted(value) : value);

const GENERATED_ID = /^(?:\d+|[\da-f]{24}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/iu;

const fenceUnlessGenerated = (id: unknown) =>
  typeof id === "string" && GENERATED_ID.test(id) ? id : fence(id);

const objectOf = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

const projectEvent = (row: EventRow) => {
  const { actor, target, onBehalfOf, changes } = row;
  return {
    id: row.id,
    occurredAt: row.occurredAt,
    action: row.action,
    status: row.status,
    via: row.via,
    actor: {
      type: objectOf(actor).type,
      docId: fenceUnlessGenerated(objectOf(actor).docId),
      label: fence(objectOf(actor).label),
    },
    onBehalfOf: onBehalfOf ? { label: fence(objectOf(onBehalfOf).label) } : undefined,
    target: {
      kind: objectOf(target).kind,
      slug: objectOf(target).slug,
      docId: fenceUnlessGenerated(objectOf(target).docId),
      label: fence(objectOf(target).label),
    },
    changes: Array.isArray(changes) ? changes.slice(0, MCP_MAX_CHANGES) : undefined,
  };
};

export const queryEvents =
  (opts: ResolvedOptions) =>
  async ({
    input,
    req,
    caller,
  }: Pick<PanelHandlerArgs<QueryEventsInput>, "input" | "req" | "caller">) => {
    const where = whereOf(input);
    const { docs, hasMore } = await createPageReader(
      caller,
      opts.slug,
      where,
      input.limit
    )(input.after);
    const rows = docs as unknown as EventRow[];

    await recordAuditEvent(req, opts, {
      action: "audit.export",
      target: { kind: "audit", slug: opts.slug },
      metadata: {
        format: "mcp",
        whereFields: whereFieldPaths(where).slice(0, MAX_WHERE_PATHS),
        maxRows: input.limit,
      },
    });

    return {
      untrustedText: UNTRUSTED_NOTICE,
      from: input.from,
      to: input.to,
      nextCursor: hasMore ? nextCursorOf(rows) : undefined,
      events: rows.map(projectEvent),
    };
  };
