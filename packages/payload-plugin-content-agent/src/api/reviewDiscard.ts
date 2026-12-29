import type { PayloadHandler, PayloadRequest } from "payload";
import { isDocId, isRecord, type DocFields } from "../borders.js";
import type { SchemaContext, SchemaField } from "../types.js";
import type { MemoryService } from "../memory/index.js";
import { DISCARDED_OP, type StoredChange } from "../memory/storage/changesets.js";
import { localOptions, storedId } from "../agent/access/personRequest.js";
import { openValues } from "../agent/access/sealedValues.js";
import { holdsSessions, withoutSessions } from "../agent/access/loginSessions.js";
import { duringWriteCall, newWriteCall } from "../agent/access/writeCall.js";
import { loadUserAccess, type UserAccess } from "../agent/access/userAccess.js";
import { planRestore } from "../agent/content/restorePlan.js";
import { principalOf } from "./principal.js";
import { readJsonBody } from "./requestBody.js";

type SchemaGetter = (req: PayloadRequest) => Promise<SchemaContext>;
type MemoryGetter = () => Promise<MemoryService | null>;

export type DiscardStatus =
  | "restored"
  | "unchanged"
  | "changed-since"
  | "created"
  | "no-snapshot"
  | "failed";

export interface DiscardResult {
  collection: string;
  id: string;
  locale?: string;
  status: DiscardStatus;
  /** Fields that went back to their value from before the conversation. */
  restored?: string[];
  /** Fields someone changed after the agent. They are kept until the request has `force`. */
  changedSince?: string[];
  error?: string;
}

interface DiscardTarget {
  global: string | null;
  fields: SchemaField[];
  hasDrafts: boolean;
}

const MAX_DOCUMENTS = 100;
const SECRET_CHANGED =
  "The secret of Payload changed after this edit, so the hidden values cannot come back. Restore the document from its versions.";

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

function targetOf(schema: SchemaContext, collection: string): DiscardTarget | null {
  const global = collection.startsWith("global:") ? collection.slice("global:".length) : null;
  const entry = global
    ? schema.globals.find((candidate) => candidate.slug === global)
    : schema.collections.find((candidate) => candidate.slug === collection);

  return entry ? { global, fields: entry.fields, hasDrafts: entry.hasDrafts } : null;
}

// Runs as the person, like a save in the admin: their access, and another person's lock holds.
async function readCurrent(
  req: PayloadRequest,
  target: DiscardTarget,
  change: StoredChange
): Promise<DocFields | null> {
  const options = {
    depth: 0,
    draft: true,
    ...localOptions({ user: req.user!, req }),
    ...(change.locale ? { locale: change.locale, fallbackLocale: false as const } : {}),
  };

  // security-allow local-api: localOptions sets overrideAccess: false and the user
  if (target.global) return req.payload.findGlobal({ slug: target.global, ...options });
  // security-allow local-api: localOptions sets overrideAccess: false and the user
  const doc: DocFields | null = await req.payload.findByID({
    collection: change.collection,
    id: storedId(req.payload, change.collection, change.id),
    disableErrors: true,
    ...options,
  });

  return holdsSessions(req.payload, change.collection) ? withoutSessions(doc) : doc;
}

/**
 * Writes the old values as the person may write them. A block or a row that comes back also gets
 * the values that the person never saw. Payload drops a field that they may not set, so this write
 * goes past its access rules: `fitWrite` checked them.
 */
async function writeRestored(
  { req, access }: DiscardRun,
  target: DiscardTarget,
  change: StoredChange,
  patch: DocFields
): Promise<string[]> {
  const { id, locale, restore } = change;
  const full = openValues(req.payload, change.full);

  if (!full) throw new Error(SECRET_CHANGED);
  const to = target.global ? { global: target.global } : { collection: change.collection };
  const write = { ...(target.global ? {} : { id }), locale, data: patch };
  const refused = await access.writeRefusal("update", to, write);

  if (refused) throw new Error(refused);
  // Nobody typed these values, so a closed field is left out and does not stop the rest.
  const old = { ...restore, ...full };
  const fitted = await duringWriteCall(newWriteCall({}), () =>
    access.fitWrite("update", to, { ...write, old })
  );

  if ("refused" in fitted) throw new Error(fitted.refused);
  const { data, leftOut } = fitted;
  const options = {
    data: target.hasDrafts ? { ...data, _status: "draft" } : data,
    draft: target.hasDrafts,
    depth: 0,
    ...localOptions({ user: req.user!, req }),
    overrideAccess: true,
    overrideLock: false,
    ...(locale ? { locale } : {}),
  };

  if (target.global) {
    // security-allow local-api: writeRefusal and fitWrite checked the rights above
    await req.payload.updateGlobal({ slug: target.global, ...options });
  } else {
    // security-allow local-api: writeRefusal and fitWrite checked the rights above
    await req.payload.update({
      collection: change.collection,
      id: storedId(req.payload, change.collection, id),
      ...options,
    });
  }

  return leftOut;
}

interface DiscardRun {
  req: PayloadRequest;
  schema: SchemaContext;
  access: UserAccess;
  memory: MemoryService;
  conversationId: string;
  force: boolean;
}

async function discardChange(run: DiscardRun, change: StoredChange): Promise<DiscardResult> {
  const { req, schema, memory, conversationId, force } = run;
  const { collection, id, locale } = change;
  const result = { collection, id, ...(locale ? { locale } : {}) };
  const target = targetOf(schema, collection);

  if (change.op === DISCARDED_OP) return { ...result, status: "unchanged" };
  if (!target) return { ...result, status: "failed", error: `Unknown target "${collection}"` };
  if (!change.restore) return { ...result, status: "no-snapshot" };
  if (Object.keys(change.restore).length === 0) return { ...result, status: "created" };

  try {
    const current = await readCurrent(req, target, change);

    if (!current) return { ...result, status: "failed", error: "The document was not found" };
    // Without the fields that this person may not set: a hook of the site changes them itself.
    const { fields } = targetOf(run.access.updateSchema, collection) ?? target;
    const plan = planRestore(
      fields,
      { restore: change.restore, after: change.after, current },
      force
    );

    const leftOut = plan.restored.length
      ? await writeRestored(run, target, change, plan.patch)
      : [];
    const restored = plan.restored.filter((name) => !leftOut.includes(name));
    // Read again as the person: the answer of the write holds the values that they cannot see.
    const written = plan.restored.length
      ? ((await readCurrent(req, target, change)) ?? current)
      : current;
    const discarded = plan.changedSince.length === 0;
    // A field someone changed keeps the agent's value as its "after": the next discard then
    // still sees that it was changed.
    const after = discarded ? written : { ...change.after, ...plan.patch };

    await memory.changesets.settle(conversationId, change, { after, discarded });

    return {
      ...result,
      status: !discarded ? "changed-since" : plan.restored.length ? "restored" : "unchanged",
      ...(restored.length ? { restored } : {}),
      ...(discarded ? {} : { changedSince: plan.changedSince }),
    };
  } catch (err) {
    return { ...result, status: "failed", error: errorText(err) };
  }
}

interface DocumentRef {
  collection: string;
  id: string;
}

function documentsOf(value: unknown): DocumentRef[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_DOCUMENTS) return null;
  const documents: DocumentRef[] = [];

  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.collection !== "string" || !entry.collection) return null;
    if (!isDocId(entry.id)) return null;
    documents.push({ collection: entry.collection, id: String(entry.id) });
  }

  return documents;
}

/**
 * Brings the documents back to their state from before the conversation changed them.
 * A document the conversation created stays: the agent removes nothing.
 */
export function createDiscardHandler(
  getSchema: SchemaGetter,
  getMemory: MemoryGetter
): PayloadHandler {
  return async (req) => {
    if (!req.user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await readJsonBody(req);
    const documents = documentsOf(body.documents);

    if (typeof body.conversationId !== "string" || !body.conversationId || !documents) {
      return Response.json(
        { error: `conversationId and documents[] (1 to ${MAX_DOCUMENTS}) are required` },
        { status: 400 }
      );
    }

    const memory = await getMemory();
    const conversation = memory ? await memory.conversations.findById(body.conversationId) : null;

    if (
      !memory ||
      !conversation ||
      String(conversation.userId) !== principalOf(req.user, req.payload)
    ) {
      return Response.json({ error: "No stored changes for this conversation" }, { status: 404 });
    }

    const schema = await getSchema(req);
    const run: DiscardRun = {
      req,
      schema,
      access: await loadUserAccess({ payload: req.payload, user: req.user, schema, req }),
      memory,
      conversationId: body.conversationId,
      force: body.force === true,
    };
    const results: DiscardResult[] = [];

    for (const { collection, id } of documents) {
      const changes = await memory.changesets.listForDocument(run.conversationId, collection, id);

      if (!changes.length) results.push({ collection, id, status: "no-snapshot" });
      for (const change of changes) results.push(await discardChange(run, change));
    }

    return Response.json({ results });
  };
}
