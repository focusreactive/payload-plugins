import { GuardError } from "@focus-reactive/payload-plugin-guard";
import { KEYPHRASES_COLLECTION_SLUG, KEYPHRASES_PATH, KEYPHRASE_USAGE_PATH } from "../../constants";
import { canonicalIntent } from "../../keyphrases/text";
import { sanitizeStoredKeyphrases, type StoredKeyphrase } from "../../keyphrases/stored";
import type { SeoPluginOptions } from "../../types/config";
import { findReadableDocs } from "../docTargets";
import { invalidRequest, readObject } from "../http";
import { canUpdateDoc, readReadableDoc } from "./authorize";
import { findRow, findRowsSharingIntent } from "./rows";
import type { DocRef, KeyphraseRow, KeyphraseScope, SeoGuard, SystemFor } from "./types";

const STORE_REASON = "store the keyphrases of a document the caller can update";

interface KeyphraseWrite {
  keyphrases: StoredKeyphrase[];
  ifAbsent: boolean;
}

function intentsOf(keyphrases: StoredKeyphrase[]): string[] {
  return [...new Set(keyphrases.map((k) => canonicalIntent(k.text)).filter(Boolean))];
}

function readKeyphraseWrite(raw: unknown): { source: Record<string, unknown> } & KeyphraseWrite {
  const source = readObject(raw);
  if (!Array.isArray(source.keyphrases)) return invalidRequest();

  return {
    source,
    keyphrases: sanitizeStoredKeyphrases(source.keyphrases),
    ifAbsent: source.ifAbsent === true,
  };
}

async function writeToExistingRow(
  system: SystemFor,
  row: KeyphraseRow,
  { keyphrases, ifAbsent }: KeyphraseWrite
): Promise<Response | { keyphrases: StoredKeyphrase[] }> {
  if (ifAbsent) {
    return Response.json({ keyphrases: sanitizeStoredKeyphrases(row.keyphrases) }, { status: 409 });
  }

  await system(STORE_REASON).update({
    collection: KEYPHRASES_COLLECTION_SLUG,
    id: row.id,
    data: { keyphrases, intents: intentsOf(keyphrases) },
  });

  return { keyphrases };
}

async function createRow(system: SystemFor, ref: DocRef, write: KeyphraseWrite) {
  try {
    await system(STORE_REASON).create({
      collection: KEYPHRASES_COLLECTION_SLUG,
      data: {
        docCollection: ref.collection,
        docId: ref.docId,
        locale: ref.locale,
        keyphrases: write.keyphrases,
        intents: intentsOf(write.keyphrases),
      },
    });
  } catch (err) {
    const createdMeanwhile = await findRow(system, ref);
    if (!createdMeanwhile) throw err;

    return writeToExistingRow(system, createdMeanwhile, write);
  }

  return { keyphrases: write.keyphrases };
}

export function registerKeyphraseEndpoints(
  guard: SeoGuard,
  scope: KeyphraseScope,
  access: SeoPluginOptions["access"]
): void {
  guard.endpoint({
    kind: "panel",
    capability: "viewKeyphrases",
    method: "get",
    path: KEYPHRASES_PATH,
    handler: async ({ req, query, caller, system }) => {
      const ref = await readReadableDoc({ req, caller, guard, scope }, query);
      const [row, canUpdate, mayEdit] = await Promise.all([
        findRow(system, ref),
        canUpdateDoc(caller, ref),
        access.editKeyphrases({ req }),
      ]);

      return {
        keyphrases: sanitizeStoredKeyphrases(row?.keyphrases),
        indexed: Boolean(row),
        canUpdate: canUpdate && mayEdit,
      };
    },
  });

  guard.endpoint({
    kind: "panel",
    capability: "editKeyphrases",
    method: "put",
    path: KEYPHRASES_PATH,
    input: readKeyphraseWrite,
    handler: async ({ input: { source, ...write }, req, caller, system }) => {
      const ref = await readReadableDoc({ req, caller, guard, scope }, source);
      if (!(await canUpdateDoc(caller, ref))) throw new GuardError(403, "Forbidden");

      const row = await findRow(system, ref);

      if (row) return writeToExistingRow(system, row, write);
      if (write.keyphrases.length === 0) return { keyphrases: [] };

      return createRow(system, ref, write);
    },
  });

  guard.endpoint({
    kind: "panel",
    capability: "viewKeyphrases",
    method: "get",
    path: KEYPHRASE_USAGE_PATH,
    handler: async ({ req, query, caller, system }) => {
      const ref = await readReadableDoc({ req, caller, guard, scope }, query);
      const intent = typeof query.phrase === "string" ? canonicalIntent(query.phrase) : "";
      if (!intent) return { docs: [] };

      const rows = await findRowsSharingIntent(system, ref, intent, scope.collections);
      const targets = rows.map((row) => ({ collection: row.docCollection, docId: row.docId }));
      const found = await findReadableDocs(req, targets, { locale: ref.locale, titleOnly: true });

      return { docs: found.map(({ summary }) => summary) };
    },
  });
}
