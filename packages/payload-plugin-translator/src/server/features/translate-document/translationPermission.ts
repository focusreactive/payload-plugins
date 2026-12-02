import { type Gate, principalOf, project, system } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, Payload, PayloadRequest, TypedUser } from "payload";
import { docAccessOperation } from "payload";

import type { Acting } from "../../shared/payload/acting.js";
import { actingAs, localRequest } from "../../shared/payload/acting.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import type { TranslatorAccess } from "../../shared/access/capabilities.js";
import { PermissionCheckFailed } from "./PermissionCheckFailed.js";
import { RequesterMissing } from "./RequesterMissing.js";
import { TranslationRefused } from "./TranslationRefused.js";

/**
 * A refusal is an **absent key** — Payload's sanitizer deletes what it set to `false` — so
 * `update: false` is a value it cannot emit and a refused collection arrives as nothing at all. A
 * grant is the literal `true`, or `{ permission: true, where }` when the rule returned a query, which
 * has already been run against this document.
 */
type Grant = boolean | { permission?: boolean };

type DocPermissions = { update?: Grant };

function isGranted(value: Grant | undefined): boolean {
  if (value === true) return true;
  return typeof value === "object" && value !== null && value.permission === true;
}

/**
 * `docAccessOperation` is generic over the host's own slugs and wants Payload's sanitized
 * `Collection`, neither of which a plugin registered at config time can name.
 */
type EvaluateDocAccess = (args: {
  id: string;
  collection: unknown;
  data: Record<string, unknown>;
  req: PayloadRequest;
}) => Promise<DocPermissions>;

const evaluateDocAccess = docAccessOperation as unknown as EvaluateDocAccess;

async function evaluate(args: Parameters<EvaluateDocAccess>[0]): Promise<DocPermissions> {
  try {
    return await evaluateDocAccess(args);
  } catch (error) {
    throw new PermissionCheckFailed(
      error instanceof Error ? error.message : "the access rules could not be evaluated",
      { cause: error }
    );
  }
}

/**
 * Whether the collection's rules allow this exact payload to be written in `locale` by the acting
 * user.
 *
 * `data` must be the payload that write will send. Payload evaluates the same rule with the same
 * argument (`updateByID`: `executeAccess({ id, data, req })`), so a rule reading `data` gives one
 * answer here and a different one at the write if it is asked about anything else — and at the write
 * a refusal is a `Forbidden` inside the caller's transaction, which takes their save with it. Asking
 * Payload's own evaluator first is what keeps a refusal costing only the translation.
 */
export async function mayWrite(query: {
  acting: Acting;
  collection: CollectionSlug;
  id: string;
  data: Record<string, unknown>;
  locale: string;
}): Promise<boolean> {
  const { acting, collection, id, data, locale } = query;
  const req = await acting.req(locale);
  const permissions = await evaluate({
    id,
    collection: req.payload.collections[collection],
    data,
    req,
  });
  return isGranted(permissions.update);
}

const holds = async (gate: Gate, req: PayloadRequest) => (await gate({ req })) === true;

/**
 * The stored requester, re-established as a user the translation acts as. Their rights are asked
 * again here, not remembered from when the job was queued: a user who has since lost the capability,
 * left the admin collection or been deleted gets nothing written. There is no path that writes
 * without a user - a job with nobody behind it is refused.
 */
export async function rebuildRequester(
  payload: Payload,
  scope: RequestScope,
  access: TranslatorAccess,
  publishes: boolean
): Promise<Acting> {
  const stored = scope.requester;
  if (!stored) throw new RequesterMissing(null, null);

  const userCollection = payload.config.admin.user;
  if (stored.userCollection !== userCollection) {
    throw new RequesterMissing(stored.userId, stored.userCollection);
  }

  const lookup = await localRequest(payload);
  const found = await system(
    lookup,
    "load the user who requested this translation, so the translation acts with that user's own rights",
    [userCollection as CollectionSlug]
  )
    .findByID({
      collection: userCollection as CollectionSlug,
      id: stored.userId,
      depth: payload.collections[userCollection as CollectionSlug]?.config?.auth?.depth,
    })
    .catch(() => null);
  if (!found) throw new RequesterMissing(stored.userId, stored.userCollection);

  const user = project(found, (doc) => ({ ...doc, collection: userCollection }) as TypedUser);
  const acting = actingAs(payload, user, scope);
  const req = await acting.req();
  const principal = await principalOf(req);
  const allowed =
    principal.kind === "panel" &&
    (await holds(access.translate, req)) &&
    (!publishes || (await holds(access.publish, req)));
  if (!allowed) throw new TranslationRefused();
  return acting;
}
