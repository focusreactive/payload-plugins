import { createHmac } from "node:crypto";
import {
  AuthenticationError,
  LockedAuth,
  formatNames,
  toWords,
  type AfterErrorHook,
  type Payload,
  type PayloadRequest,
} from "payload";
import {
  FAILED_LOGIN_REPEAT_THRESHOLD,
  FAILED_LOGIN_REPEAT_RESERVE,
  FAILED_LOGIN_WINDOW_MS,
  MAX_FAILED_LOGIN_EVENTS_PER_WINDOW,
  MAX_TRACKED_LOGIN_IDENTIFIERS,
  MAX_LOGIN_IDENTIFIER_LENGTH,
} from "../constants";
import { recordAuditEventOutsideTransaction } from "../core/writeEvent";
import type { ResolvedOptions } from "../options";
import { failOpen } from "../utils/failOpen";

type FailedLogin = { slug: string; reason: string; identifier?: string };

type AuthCollectionConfig = {
  slug: string;
  auth?: boolean | { disableLocalStrategy?: unknown };
  graphQL?: false | { singularName?: string };
};

type ArgumentNode = {
  name?: { value?: string };
  value?: { kind?: string; value?: unknown; name?: { value?: string } };
};

type FieldNode = { name?: { value?: string }; arguments?: readonly ArgumentNode[] };

type GraphQLErrorLike = { nodes?: readonly FieldNode[]; originalError?: unknown };

type Credentials = { email?: unknown; username?: unknown };

type GraphQLBody = { variables?: Record<string, unknown> };

type LoginWindow = {
  startedAt: number;
  recorded: number;
  recordedForRepeats: number;
  notRecorded: number;
  attempts: Map<string, number>;
};

const IDENTIFIER_ARGUMENTS: ReadonlySet<string> = new Set(["email", "username"]);

const failureReasonOf = (error: unknown): string | undefined => {
  if (error instanceof LockedAuth) return "locked";
  if (error instanceof AuthenticationError) return "invalid_credentials";
  return undefined;
};

const LOGIN_SEGMENT = "login";

const TRAILING_SLASHES = /\/+$/u;

const lastSegmentAsMatched = (url: string | undefined): string => {
  const pathname = new URL(url ?? "/", "http://x/").pathname.replace(TRAILING_SLASHES, "");
  return decodeURIComponent(pathname.slice(pathname.lastIndexOf("/") + 1)).toLowerCase();
};

const isLoginPath = (url: string | undefined): boolean => {
  try {
    return lastSegmentAsMatched(url) === LOGIN_SEGMENT;
  } catch {
    return false;
  }
};

const hasLoginMutation = (config: AuthCollectionConfig): boolean =>
  Boolean(config.auth) &&
  config.graphQL !== false &&
  !(typeof config.auth === "object" && config.auth.disableLocalStrategy);

const loginMutationName = (config: AuthCollectionConfig): string => {
  const singularName = config.graphQL ? config.graphQL.singularName : undefined;
  return `login${singularName ? toWords(singularName, true) : formatNames(config.slug).singular}`;
};

const loginMutationsByCollections = new WeakMap<object, Map<string, string>>();

function collectionSlugByLoginMutation(payload: Payload): Map<string, string> {
  const collections = payload.collections as unknown as Record<
    string,
    { config?: AuthCollectionConfig } | undefined
  >;
  const cached = loginMutationsByCollections.get(collections);
  if (cached) return cached;
  const slugByMutation = new Map<string, string>();
  for (const entry of Object.values(collections ?? {})) {
    const config = entry?.config;
    if (config && hasLoginMutation(config))
      slugByMutation.set(loginMutationName(config), config.slug);
  }
  loginMutationsByCollections.set(collections, slugByMutation);
  return slugByMutation;
}

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

const submittedIdentifier = (credentials: Credentials | undefined): string | undefined =>
  nonEmptyString(credentials?.email) ?? nonEmptyString(credentials?.username);

function argumentValue(argument: ArgumentNode, variables: Record<string, unknown>): unknown {
  const { value } = argument;
  if (value?.kind === "Variable") return variables[value.name?.value ?? ""];
  return value?.kind === "StringValue" ? value.value : undefined;
}

function identifierOfMutation(field: FieldNode, body: GraphQLBody | undefined) {
  const variables = body?.variables ?? {};
  const credentials = Object.fromEntries(
    (field.arguments ?? [])
      .filter((argument) => IDENTIFIER_ARGUMENTS.has(argument.name?.value ?? ""))
      .map((argument) => [argument.name?.value, argumentValue(argument, variables)])
  );
  return submittedIdentifier(credentials);
}

function failedGraphQLLogin(error: unknown, req: PayloadRequest): FailedLogin | undefined {
  const { originalError, nodes } = error as GraphQLErrorLike;
  const reason = failureReasonOf(originalError);
  const field = nodes?.[0];
  const mutation = field?.name?.value;
  if (!(reason && field && mutation?.startsWith("login"))) return undefined;
  const slug = collectionSlugByLoginMutation(req.payload).get(mutation);
  if (!slug) return undefined;
  return { slug, reason, identifier: identifierOfMutation(field, req.data as GraphQLBody) };
}

function failedRestLogin(error: Error, req: PayloadRequest, slug: string): FailedLogin | undefined {
  const reason = failureReasonOf(error);
  if (!(reason && isLoginPath(req.url))) return undefined;
  return { slug, reason, identifier: submittedIdentifier(req.data as Credentials | undefined) };
}

function detectFailedLogin(
  error: Error,
  req: PayloadRequest,
  collectionSlug: string | undefined
): FailedLogin | undefined {
  if (collectionSlug) return failedRestLogin(error, req, collectionSlug);
  if (req.payloadAPI === "GraphQL") return failedGraphQLLogin(error, req);
  return undefined;
}

const fingerprintOf = (payload: Payload, identifier: string): string =>
  createHmac("sha256", payload.secret)
    .update(identifier.slice(0, MAX_LOGIN_IDENTIFIER_LENGTH).trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);

const loginWindows = new WeakMap<object, LoginWindow>();

const freshWindow = (now: number, notRecorded: number): LoginWindow => ({
  startedAt: now,
  recorded: 0,
  recordedForRepeats: 0,
  notRecorded,
  attempts: new Map(),
});

const countAttempt = (window: LoginWindow, accountKey: string): number => {
  const previous = window.attempts.get(accountKey);
  if (previous === undefined && window.attempts.size >= MAX_TRACKED_LOGIN_IDENTIFIERS) return 1;
  const attempts = (previous ?? 0) + 1;
  window.attempts.set(accountKey, attempts);
  return attempts;
};

const OPEN_SLOTS = MAX_FAILED_LOGIN_EVENTS_PER_WINDOW - FAILED_LOGIN_REPEAT_RESERVE;

const takeSlot = (window: LoginWindow, attempts: number): boolean => {
  if (window.recorded - window.recordedForRepeats < OPEN_SLOTS) {
    window.recorded += 1;
    return true;
  }
  if (
    attempts >= FAILED_LOGIN_REPEAT_THRESHOLD &&
    window.recordedForRepeats < FAILED_LOGIN_REPEAT_RESERVE
  ) {
    window.recorded += 1;
    window.recordedForRepeats += 1;
    return true;
  }
  return false;
};

function admitFailedLogin(
  payload: Payload,
  now: number,
  accountKey: string
): { notRecorded: number } | undefined {
  const current = loginWindows.get(payload);
  const window =
    current && now - current.startedAt < FAILED_LOGIN_WINDOW_MS
      ? current
      : freshWindow(now, current?.notRecorded ?? 0);
  loginWindows.set(payload, window);
  if (!takeSlot(window, countAttempt(window, accountKey))) {
    window.notRecorded += 1;
    return undefined;
  }
  const { notRecorded } = window;
  window.notRecorded = 0;
  return { notRecorded };
}

export function buildFailedLoginHook(opts: ResolvedOptions): AfterErrorHook {
  const recordFailedLogin = async (
    error: Error,
    req: PayloadRequest,
    collectionSlug: string | undefined
  ) => {
    const failure = detectFailedLogin(error, req, collectionSlug);
    if (!failure) return;
    const identifierHash = failure.identifier
      ? fingerprintOf(req.payload, failure.identifier)
      : undefined;
    const admitted = admitFailedLogin(req.payload, Date.now(), identifierHash ?? "");
    if (!admitted) return;
    await recordAuditEventOutsideTransaction(req, opts, {
      action: "auth.login_failed",
      status: "failure",
      target: { kind: "auth", slug: failure.slug },
      metadata: {
        reason: failure.reason,
        ...(identifierHash ? { identifierHash } : {}),
        ...(admitted.notRecorded > 0 ? { notRecordedBefore: admitted.notRecorded } : {}),
      },
      localized: false,
      actorOverride: { actor: { type: "anonymous", source: "inferred" } },
    });
  };

  return async ({ error, req, collection }) => {
    if (!req) return;
    await failOpen(req.payload, "could not record the failed login", () =>
      recordFailedLogin(error, req, collection?.slug)
    );
  };
}
