import { isDocId } from "../../../borders.js";
import type { DocId } from "../../../borders.js";
import { localOptions, storedId } from "../../access/personRequest.js";
import { executeMcpWrite, mcpWriteError, parseMcpDoc } from "../../mcpParse.js";
import type { DocResult, DocTarget, IoTransport, WriteOptions } from "../documentIo.js";
import { hasNoDrafts, noDraftsRefusal } from "../draftsOnly.js";
import { manyDocumentsRefusal } from "../manyDocuments.js";
import { dropsRowIds, emptyFieldRefusal, fitNulls, rowIdsRefusal } from "../../mcpNulls.js";
import { CHAT_SURFACE } from "../../toolSurface.js";
import {
  MCP_RESERVED_UPDATE_PARAMS,
  callMcp,
  callOptions,
  declaredParams,
  idForTool,
  mcpTool,
  noAccess,
  targetLabel,
  transports,
  undeclaredError,
} from "./context.js";
import type { IoContext } from "./context.js";
import { lockRefusal } from "./editLock.js";
import { writeLocal } from "./localAccess.js";

// A target without drafts has no draft to save: the write is the live document.
const draftSave = (io: IoContext, target: DocTarget, patch: Record<string, unknown>) =>
  hasNoDrafts(io.schema, target)
    ? { data: patch, draft: false }
    : { data: { ...patch, _status: "draft" }, draft: true };

async function writeGlobal(
  io: IoContext,
  target: DocTarget,
  slug: string,
  opts: WriteOptions
): Promise<DocResult> {
  const { patch, locale } = opts;

  if (!io.local) return noAccess(io, target, "write");
  const { local } = io;
  const { data: fields, draft } = draftSave(io, target, patch);

  return writeLocal(io, { operation: "update", target }, { data: fields, locale }, (data) =>
    local.payload.updateGlobal({
      slug,
      data,
      draft,
      depth: 0,
      ...localOptions(local),
      // The Local API skips document locks by default; `false` protects a document that a
      // person has open in the admin.
      overrideLock: false,
      ...(locale ? { locale } : {}),
    })
  );
}

/** A site tool that declares its parameters without `draft` saves the live document. */
function writesNoDraft(io: IoContext, target: DocTarget, updateTool: string): boolean {
  const declared = declaredParams(io, updateTool);

  return (
    !hasNoDrafts(io.schema, target) && Object.keys(declared).length > 0 && !("draft" in declared)
  );
}

/**
 * What the tool cannot save and only the Local API can. The write gate sends such a write to this
 * layer, so without the Local API the tool would only send it back.
 */
function unsavableRefusal(
  io: IoContext,
  target: DocTarget,
  updateTool: string,
  patch: Record<string, unknown>
): string | null {
  const tool = io.mcpTools[updateTool];

  if (io.access?.needsRowIds(target) && dropsRowIds(tool, patch)) return rowIdsRefusal(updateTool);

  return fitNulls(tool, patch).refused ? emptyFieldRefusal(updateTool) : null;
}

async function writeThroughMcp(
  io: IoContext,
  target: DocTarget,
  updateTool: string,
  opts: WriteOptions & { id: DocId }
): Promise<DocResult> {
  const { id, patch, locale, callId } = opts;
  const undeclared = undeclaredError(io, updateTool, locale ? ["locale"] : []);

  if (undeclared) return { error: `Nothing was written to ${targetLabel(target)}: ${undeclared}` };
  const { data, draft } = draftSave(io, target, patch);
  const res = await executeMcpWrite(
    (input, options) => callMcp(io, updateTool, input, options.toolCallId),
    {
      id: idForTool(io, updateTool, target.collection ?? "", id),
      ...data,
      ...(draft ? { draft } : {}),
      ...(locale ? { locale } : {}),
    },
    callOptions(callId)
  );
  const writeErr = mcpWriteError(res);

  if (writeErr) return { error: writeErr };

  return { doc: parseMcpDoc(res) ?? undefined };
}

async function writeCollectionDoc(
  io: IoContext,
  target: DocTarget,
  transport: IoTransport,
  opts: WriteOptions
): Promise<DocResult> {
  const { id, patch, locale } = opts;
  const collection = target.collection ?? "";

  if (!isDocId(id)) return { error: `An id is required to write ${targetLabel(target)}.` };
  const reservedCollisions = Object.keys(patch).filter((key) =>
    MCP_RESERVED_UPDATE_PARAMS.has(key)
  );

  if (transport === "mcp" && reservedCollisions.length > 0 && io.local === null) {
    return {
      error:
        `Field(s) ${reservedCollisions.map((key) => `"${key}"`).join(", ")} collide with MCP update control parameters ` +
        `and cannot be written through the MCP transport. Rename the field or enable the Local API fallback.`,
    };
  }

  const updateTool = mcpTool(io, "update", collection);

  if (transport === "mcp" && updateTool && reservedCollisions.length === 0) {
    const noDraft = writesNoDraft(io, target, updateTool);

    // Without the `draft` parameter the tool cannot save a draft: the Local API saves it.
    if (noDraft && !io.local)
      return {
        error: `Nothing was written to ${targetLabel(target)}: the site's tool "${updateTool}" takes no \`draft\`, so the write would change the live document and not the draft. Tell the person that this tool of the site does not write drafts.`,
      };
    // The Local API takes every `null`. Without it the tool gets the rows without the ones
    // it refuses.
    const fit = fitNulls(io.mcpTools[updateTool], patch);

    const losesValues =
      io.access?.needsRowIds(target) && dropsRowIds(io.mcpTools[updateTool], patch);

    const unsavable = io.local ? null : unsavableRefusal(io, target, updateTool, fit.input);

    if (unsavable) return { error: unsavable };
    if ((!noDraft && !fit.refused && !losesValues) || !io.local)
      return writeThroughMcp(io, target, updateTool, { ...opts, id, patch: fit.input });
  }

  if (!io.local) return noAccess(io, target, "write");
  const { local } = io;
  const { data: fields, draft } = draftSave(io, target, patch);

  return writeLocal(io, { operation: "update", target }, { id, data: fields, locale }, (data) =>
    local.payload.update({
      collection,
      id: storedId(local.payload, collection, id),
      data,
      draft,
      depth: 0,
      ...localOptions(local),
      overrideLock: false,
      ...(locale ? { locale } : {}),
    })
  );
}

export async function write(
  io: IoContext,
  target: DocTarget,
  opts: WriteOptions
): Promise<DocResult> {
  if (io.access && !io.access.allows("update", target)) return noAccess(io, target, "write");
  const refusal = noDraftsRefusal(io.schema, target, CHAT_SURFACE, {
    approvals: io.approvals,
    ids: opts.id === undefined ? [] : [opts.id],
  });

  if (refusal) return { error: refusal };
  const tooMany = manyDocumentsRefusal(target, {
    approvals: io.approvals,
    ids: opts.id === undefined ? [] : [opts.id],
  });

  if (tooMany) return { error: tooMany };
  const { write: transport } = transports(io, target);

  if (!transport) return noAccess(io, target, "write");
  const locked = await lockRefusal(io, target, opts.id);

  if (locked) return { error: locked };

  try {
    if (target.global) return await writeGlobal(io, target, target.global, opts);

    return await writeCollectionDoc(io, target, transport, opts);
  } catch (err) {
    return { error: `${err instanceof Error ? err.message : String(err)}` };
  }
}
