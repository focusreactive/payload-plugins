import { createLocalReq, type CollectionSlug, type Payload, type PayloadRequest } from "payload";
import { CUSTOM_CONFIG_KEY } from "../constants";
import { auditSystemOf } from "./auditSystem";
import type { AuditAction, AuditEvent, AuditTarget } from "../types";
import { configuredLocale, configuredLocalesOf } from "../utils/locales";
import { logError } from "../utils/logError";
import { withoutNulCharacters } from "../utils/withoutNulCharacters";
import { type ClientIpSource, clientInfoOf } from "./clientInfo";
import { failOpenInsert } from "./failOpenInsert";
import { getRequestId } from "./requestState";
import { type ReqLike, type ResolvedActor, resolveActor } from "./resolveActor";

export type AuditEventArgs = {
  action: AuditAction;
  target: AuditTarget;
  status?: AuditEvent["status"];
  changes?: string[];
  overrideAccess?: boolean;
  metadata?: Record<string, unknown>;
  actorOverride?: Pick<ResolvedActor, "actor"> & Partial<ResolvedActor>;
  localized?: boolean;
};

export type LogAuditEventArgs = AuditEventArgs & { req?: PayloadRequest; headers?: Headers };

export type OperationEventArgs = AuditEventArgs & { occurredAt?: string };

export type EventSettings = {
  slug: string;
  recordIpAndUserAgent: boolean;
  clientIp?: ClientIpSource;
};

export const standaloneLocalReq = (): ReqLike => ({ context: {}, payloadAPI: "local" });

const targetInLocale = (
  { locale: _unchecked, ...target }: AuditTarget,
  locale: string | undefined
): AuditTarget => (locale ? { ...target, locale } : target);

export function buildEvent(
  req: ReqLike & { locale?: unknown },
  args: OperationEventArgs,
  configuredLocales: readonly string[]
): AuditEvent {
  const resolved = resolveActor(req);
  const who = args.actorOverride ? { ...resolved, ...args.actorOverride } : resolved;
  const requestLocale = args.localized === false ? undefined : req.locale;
  const locale = configuredLocale(args.target.locale || requestLocale, configuredLocales);
  const event: AuditEvent = {
    occurredAt: args.occurredAt ?? new Date().toISOString(),
    action: args.action,
    status: args.status ?? "success",
    actor: who.actor,
    via: who.via,
    target: targetInLocale(args.target, locale),
    requestId: getRequestId(req),
  };
  if (who.onBehalfOf) event.onBehalfOf = who.onBehalfOf;
  if (who.agent) event.agent = who.agent;
  if (args.changes) event.changes = args.changes;
  if (args.overrideAccess !== undefined) event.overrideAccess = args.overrideAccess;
  if (args.metadata) event.metadata = args.metadata;
  return event;
}

function buildEventOrLog(
  payload: Payload,
  { req, headers }: { req: ReqLike & { locale?: unknown }; headers?: Headers },
  args: OperationEventArgs,
  settings: EventSettings
): AuditEvent | undefined {
  try {
    const event = buildEvent(req, args, configuredLocalesOf({ payload }));
    if (!settings.recordIpAndUserAgent) return event;
    return { ...event, ...clientInfoOf(headers ?? req.headers, settings.clientIp) };
  } catch (err) {
    logError(payload, "could not build the audit event", err);
    return undefined;
  }
}

const detachedReq = (payload: Payload) => createLocalReq({}, payload);

const insertEvent = (req: PayloadRequest, slug: string, event: AuditEvent) =>
  auditSystemOf(req, "appends an event to the audit log, which nobody may write").insertRow({
    collection: slug as CollectionSlug,
    data: withoutNulCharacters(event),
  });

export async function writeAuditEvent(
  payload: Payload,
  slug: string,
  event: AuditEvent,
  req?: PayloadRequest
): Promise<void> {
  await failOpenInsert(payload, req, async (writeReq) =>
    insertEvent(writeReq ?? (await detachedReq(payload)), slug, event)
  );
}

export async function recordAuditEvent(
  req: PayloadRequest,
  settings: EventSettings,
  args: OperationEventArgs
): Promise<void> {
  const event = buildEventOrLog(req.payload, { req }, args, settings);
  if (event) await writeAuditEvent(req.payload, settings.slug, event, req);
}

export async function recordAuditEventOutsideTransaction(
  req: PayloadRequest,
  settings: EventSettings,
  args: AuditEventArgs
): Promise<void> {
  const event = buildEventOrLog(req.payload, { req }, args, settings);
  if (event) await writeAuditEvent(req.payload, settings.slug, event);
}

export async function logAuditEvent(
  payload: Payload,
  { req, headers, ...args }: LogAuditEventArgs
): Promise<void> {
  const settings = payload.config?.custom?.[CUSTOM_CONFIG_KEY] as EventSettings | undefined;
  if (!settings) return;
  const event = buildEventOrLog(
    payload,
    { req: req ?? standaloneLocalReq(), headers },
    args,
    settings
  );
  if (event) await writeAuditEvent(payload, settings.slug, event, req);
}
