import type { PayloadRequest, SharpDependency } from "payload";
import { siteAddress } from "../mcpUrl.js";
import type { ToolSet } from "ai";
import type { McpTool, Payload, PayloadUser } from "../../borders.js";
import type {
  AgentInstruction,
  EditRecordRef,
  SchemaContext,
  ResolvedPluginOptions,
} from "../../types.js";
import type { MemoryService } from "../../memory/index.js";
import type { TelemetryStorage } from "../../memory/storage/telemetry.js";
import type { UserAccess } from "../access/userAccess.js";
import { documentKey, writtenDocument } from "../access/writeCall.js";
import { guardWriteTools } from "../access/toolCalls.js";
import { createSchemaInfoTool } from "./schemaInfo.js";
import { createMemoryTools } from "./memoryTools.js";
import { createGlossaryProposalTool, glossaryTargetOf } from "./glossaryProposal.js";
import { createWebTool } from "./web.js";
import { createImportArticleTool } from "./importArticle.js";
import { createSearchContentTool } from "./searchContent.js";
import { createCheckLinksTool } from "./checkLinks.js";
import {
  createImageConverter,
  createImageLoader,
  createViewImageTool,
  hasUploads,
} from "./viewImage.js";
import { createPresentVizTools } from "./presentViz.js";
import { createCloneDocumentTool } from "./cloneDocument.js";
import { createBlockLibraryTool, createCopyBlockTool } from "./blockLibrary.js";
import { createCheckTextTools } from "./checkText.js";
import { createFindDocumentsTool } from "./findDocuments.js";
import { createContentEditorTools } from "../content/contentEditor.js";
import { createLinkProbe } from "./linkProbe.js";
import { createFindReplaceTool } from "../content/findReplace.js";
import { createDocumentIO, type DocumentIO } from "../content/documentIo.js";
import { guardBlockWrites } from "./blockWriteGuard.js";
import { omitLocaleParam } from "../content/discovery.js";
import type { ContentAgentModule } from "../../sdk/contract.js";
import { mergeModuleTools, notifyEdits, type ModuleTools } from "../../moduleHost.js";
import { createReadDocumentTool } from "./documents/readDocument.js";
import { createListDocumentsTool } from "./documents/listDocuments.js";
import { createCreateDocumentTool, creatableCollections } from "./documents/createDocument.js";
import { modelFacingMcpTools, wrapMcpTools } from "./mcp/wrapTools.js";
import { createUpdateDocumentTool, type UpdateTarget } from "./documents/updateDocument.js";
import type { WriteGateContext } from "./mcp/writeGate.js";
import { createUntrustedMarker } from "./untrusted.js";
import type { FoundUrls } from "./foundUrls.js";
import type { TurnApprovals } from "../approvals.js";
import { askBeforeWrites } from "../content/manyDocuments.js";
import type { TurnBudget } from "../turnBudget.js";
import { caught } from "../../promises.js";

interface ReadToolsSite {
  siteUrl?: string;
  /** The agent looks at images: the login headers of the person open the files. */
  images?: { sessionHeaders?: Record<string, string>; sharp?: SharpDependency };
  readsPart?: boolean;
}

export function createIoReadTools(
  io: DocumentIO,
  schema: SchemaContext,
  { siteUrl, images, readsPart }: ReadToolsSite = {}
) {
  return {
    readDocument: createReadDocumentTool(io, schema),
    listDocuments: createListDocumentsTool(io, schema),
    checkLinks: createCheckLinksTool({
      io,
      schema,
      siteUrl,
      probe: createLinkProbe(siteUrl),
      readsPart,
    }),
    ...(images && hasUploads(schema)
      ? {
          viewImage: createViewImageTool({
            io,
            schema,
            load: createImageLoader(siteUrl, images.sessionHeaders),
            ...(images.sharp ? { convert: createImageConverter(images.sharp) } : {}),
          }),
        }
      : {}),
  };
}

function createDocumentWriteTools(
  io: DocumentIO,
  writeGate: WriteGateContext,
  updateTargets: UpdateTarget[]
) {
  return {
    ...(creatableCollections(io, writeGate.schema).length
      ? { createDocument: createCreateDocumentTool(io, writeGate.schema, writeGate.recordEdits) }
      : {}),
    updateDocument: createUpdateDocumentTool(writeGate, updateTargets),
  };
}

/** What a turn keeps of the chat request. */
export interface ChatRequestFacts {
  /** The login headers of the request: a file of the site opens with the person's rights. */
  sessionHeaders?: Record<string, string>;
}

export interface CreateToolsContext {
  memory?: MemoryService;
  conversationId?: string;
  userId?: string;
  telemetry?: TelemetryStorage | null;
  payload?: Payload;
  user?: PayloadUser;
  /** The chat request: the access rules and hooks of the site read it. */
  req?: PayloadRequest;
  moduleTools?: ModuleTools[];
  recordEdits?: (refs: EditRecordRef[]) => void;
  agentInstructions?: AgentInstruction[];
  writeTracker?: { count: number; reports?: number };
  personMessage?: string;
  /** The line with the current date, one for the whole request. */
  today?: string;
  foundUrls?: FoundUrls;
  approvals?: TurnApprovals;
  budget?: TurnBudget;
  /** What the person of the request may do. The MCP tools are already guarded with it. */
  access?: UserAccess;
  request?: ChatRequestFacts;
}

export interface EditRecorderDeps {
  memory?: MemoryService | null;
  conversationId?: string;
  userId?: string;
  schema: SchemaContext;
  writeTracker?: { count: number; reports?: number };
  modules?: ContentAgentModule[];
  waitUntil?: (pending: Promise<unknown>) => void;
}

export function createEditRecorder({
  memory,
  conversationId,
  userId,
  schema,
  writeTracker,
  modules,
  waitUntil,
}: EditRecorderDeps) {
  // The first record of a document keeps its state from before the conversation, so each record
  // waits for the one before it and they reach storage in the order of the writes.
  let previous: Promise<unknown> | null = null;

  return (refs: EditRecordRef[]) => {
    if (writeTracker) writeTracker.count += refs.length;

    if (memory && conversationId) {
      // A write without a locale lands in the default one: both are one row of the review.
      const changesetRefs = refs.map(({ summary: _summary, toolName: _toolName, ...ref }) => {
        const locale = schema.defaultLocale ? (ref.locale ?? schema.defaultLocale) : undefined;
        const key = documentKey({ collection: ref.collection }, ref.id, locale);
        const { full, saved } = writtenDocument(key);

        return { ...ref, ...(saved ? { after: saved } : {}), full, locale };
      });
      const pending = previous;

      const recordInTurn = async () => {
        if (pending) await pending;
        await memory.changesets.record(conversationId, changesetRefs);
      };

      const saved = caught(recordInTurn(), (err) => {
        console.warn(
          "[Content Agent] Failed to record changeset (review panel may miss this edit):",
          err instanceof Error ? err.message : err
        );
      });

      const settle = async () => {
        await saved;
        if (previous === saved) previous = null;
      };

      previous = saved;
      void settle();
      waitUntil?.(saved);
    }

    notifyEdits(
      modules,
      refs,
      { schema, conversationId, userId, db: memory?.db ?? null },
      waitUntil
    );
  };
}

function editRecorderFor(
  schema: SchemaContext,
  options: ResolvedPluginOptions,
  { recordEdits, memory, conversationId, userId, writeTracker }: CreateToolsContext
) {
  return (
    recordEdits ??
    createEditRecorder({
      memory,
      conversationId,
      userId,
      schema,
      writeTracker,
      modules: options.modules,
    })
  );
}

function turnReadTools(
  io: DocumentIO,
  schema: SchemaContext,
  { imageInput, mcpUrl }: ResolvedPluginOptions,
  { payload, request, access }: CreateToolsContext
) {
  return createIoReadTools(io, schema, {
    // Not the origin of the request: it comes from a header that the sender chooses.
    siteUrl: payload?.config ? siteAddress(mcpUrl, payload.config) : undefined,
    images: imageInput
      ? { sessionHeaders: request?.sessionHeaders, sharp: payload?.config?.sharp }
      : undefined,
    readsPart: access?.readsPart,
  });
}

function turnMemoryTools(
  options: ResolvedPluginOptions,
  { memory, conversationId, userId, access, today }: CreateToolsContext
) {
  if (!memory || !conversationId || !userId) return {};
  const hidesShared = access?.readsPart ?? false;

  return createMemoryTools({ memory, options, conversationId, userId, hidesShared, today });
}

export function createTools<McpToolType extends McpTool>(
  mcpTools: Record<string, McpToolType>,
  schema: SchemaContext,
  options: ResolvedPluginOptions,
  context: CreateToolsContext = {}
) {
  const {
    memory,
    conversationId,
    telemetry,
    payload,
    moduleTools,
    agentInstructions,
    personMessage,
    foundUrls,
    approvals,
    access,
  } = context;
  const recordEdits = editRecorderFor(schema, options, context);
  const { updateSchema, readSchema } = access ?? { updateSchema: schema, readSchema: schema };

  const documents: { io?: DocumentIO } = {};
  const writeGate = { schema, documentIo: () => documents.io!, recordEdits, approvals, access };
  const wrapped = wrapMcpTools(mcpTools, writeGate);
  // DocumentIO gets the uncapped tools: its snapshots, diffs and saves need whole documents.
  const io: DocumentIO = createDocumentIO({
    mcpTools: wrapped.safeMcpTools,
    schema,
    // Without them the document layer has no Local API to fall back on.
    ...(options.mcpOnly ? {} : { payload, user: context.user, req: context.req }),
    approvals,
    access,
  });

  documents.io = io;

  if (approvals) askBeforeWrites({ approvals, schema, io, access });

  const untrustedInput = { seen: false };
  const marksUntrusted = createUntrustedMarker(untrustedInput);

  const tools: Record<string, McpToolType | ToolSet[string]> = {
    ...guardBlockWrites(modelFacingMcpTools(wrapped)),
    ...turnReadTools(io, readSchema, options, context),
    ...createDocumentWriteTools(io, writeGate, wrapped.updateTargets),
    cloneDocument: createCloneDocumentTool({ io, schema, readSchema, recordEdits }),
    findDocuments: createFindDocumentsTool(io, schema),
    getBlockLibrary: createBlockLibraryTool(io, readSchema),
    copyBlock: createCopyBlockTool(io, schema, recordEdits, readSchema),
    ...createPresentVizTools(),
    getSchemaInfo: createSchemaInfoTool(schema),
    web: marksUntrusted(createWebTool(foundUrls?.refusal)),
    importArticle: marksUntrusted(createImportArticleTool(io, schema, recordEdits)),
    searchContent: createSearchContentTool(io, readSchema),
    ...createContentEditorTools({
      io,
      schema: updateSchema,
      model: options.subagentModel,
      concurrency: options.bulkConcurrency,
      telemetry,
      conversationId,
      recordEdits,
      config: payload?.config,
      agentInstructions,
      bulkTimeBudgetMs: options.bulkTimeBudgetMs,
      pendingStore: memory?.pendingBulk,
      probeLink: createLinkProbe(payload?.config?.serverURL),
      personMessage,
      today: context.today,
      approvals,
      budget: context.budget,
    }),
    ...createFindReplaceTool(io, updateSchema, {
      concurrency: options.findReplaceConcurrency,
      recordEdits,
      approvals,
    }),
    ...turnMemoryTools(options, context),
    ...createCheckTextTools({
      model: options.subagentModel,
      instructions: agentInstructions ?? [],
      personMessage,
      telemetry,
      conversationId,
      budget: context.budget,
    }),
  };

  const glossaryTarget = glossaryTargetOf(options.instructions, payload?.config?.routes?.admin);

  if (glossaryTarget) {
    tools.proposeGlossaryEntry = createGlossaryProposalTool(glossaryTarget, untrustedInput);
  }

  // A site with one locale has nothing to translate into.
  if (!schema.locales?.length) delete tools.translateContent;
  mergeModuleTools(tools, moduleTools, marksUntrusted);

  return omitLocaleParam(access ? guardWriteTools(tools, access) : tools, schema);
}
