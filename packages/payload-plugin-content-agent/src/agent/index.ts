import { pageTitleOf } from "./pageTitle.js";
import { todayOf } from "./currentDate.js";
import { createTurnBudget } from "./turnBudget.js";
import { createUIMessageStreamResponse } from "ai";
import type { UIMessage } from "ai";
import type { BasePayload, PayloadRequest, TypedUser } from "payload";
import type { SchemaContext, ResolvedPluginOptions } from "../types.js";
import type { MemoryService } from "../memory/index.js";
import { captureWaitUntil } from "./keepAlive.js";
import { createAgentCallbacks } from "./telemetry.js";
import { principalOf } from "../api/principal.js";
import type { TurnMemory, TurnScope } from "./runAgent/scope.js";
import {
  checkConversationOwner,
  loadTurnMemory,
  normalizeTurnAttachments,
} from "./runAgent/prepare.js";
import {
  assembleTools,
  buildInstructionMessages,
  buildModelMessages,
  connectTurn,
  createTurnRecorder,
  describeToolCoverage,
  loadAgentInstructions,
  toolsOfPerson,
} from "./runAgent/assemble.js";
import { createOnFinish } from "./runAgent/finish.js";
import { createTurnStream } from "./runAgent/stream.js";
import { resolveMcpUrl } from "./mcpUrl.js";
import { loadUserAccess } from "./access/userAccess.js";
import { siteToolRule } from "./access/siteToolRule.js";
import { requestApprovals } from "./content/manyDocuments.js";

export interface PageContext {
  collection?: string;
  documentId?: string;
  global?: string;
}

export interface AgentRequestParams {
  messages: UIMessage[];
  payload: BasePayload;
  user: TypedUser;
  schema: SchemaContext;
  options: ResolvedPluginOptions;
  pageContext?: PageContext;
  memory?: MemoryService | null;
  conversationId?: string;
  /** The IANA time zone of the person's browser. Modules read it for reports by day. */
  timeZone?: string;
  signal?: AbortSignal;
  /** The login headers of the chat request: a file of the site opens with the person's rights. */
  sessionHeaders?: Record<string, string>;
  /** The chat request, for the access functions of the plugin options. */
  req?: PayloadRequest;
}

export async function runAgent({
  messages,
  payload,
  user,
  schema: siteSchema,
  options,
  pageContext,
  memory,
  conversationId,
  timeZone,
  signal,
  sessionHeaders,
  req,
}: AgentRequestParams): Promise<Response> {
  const userId = principalOf(user, payload);
  const waitUntil = captureWaitUntil();
  const turnMemory: TurnMemory = { promptAdditions: "", assembledContext: undefined };

  const { messages: normalizedMessages, outcomes: attachmentOutcomes } =
    await normalizeTurnAttachments(messages);

  messages = normalizedMessages;

  const owner = await checkConversationOwner({ memory, conversationId, userId });

  if (owner.refusal) return owner.refusal;
  const memoryOk = owner.memoryOk;
  const access = await loadUserAccess({ payload, user, schema: siteSchema, req });
  const { schema } = access;

  if (memory && conversationId && memoryOk) {
    await loadTurnMemory(
      { memory, conversationId, userId, messages, attachmentOutcomes, access },
      turnMemory
    );
  }

  const activeMemory = memoryOk ? memory : null;
  const telemetry = activeMemory?.telemetry ?? null;

  const writeTracker = { count: 0, reports: 0, failed: 0 };
  const turn: TurnScope = {
    messages,
    payload,
    user,
    schema,
    access,
    mayCallTool: siteToolRule(options.mcpToolAccess, req),
    options,
    pageContext,
    pageTitle: await pageTitleOf(
      { payload, user, schema, req, mcpOnly: options.mcpOnly },
      pageContext
    ),
    conversationId,
    timeZone,
    today: todayOf(timeZone),
    signal,
    userId,
    waitUntil,
    activeMemory,
    telemetry,
    turnMemory,
    writeTracker,
    approvals: requestApprovals(messages),
    budget: createTurnBudget(options.turnTokenBudget),
    request: { sessionHeaders },
    req,
  };

  return answerTurn(turn);
}

async function answerTurn(turn: TurnScope): Promise<Response> {
  const { access, conversationId, options, payload, telemetry } = turn;
  const mcpAbsoluteUrl = resolveMcpUrl(options.mcpUrl, payload.config);
  const recordEdits = createTurnRecorder(turn);

  const [mcpTools, moduleTurn] = await connectTurn(turn, mcpAbsoluteUrl, recordEdits);

  // The coverage is about the key, so it reads the tools before the limits of the person.
  const toolAvailabilityNote = describeToolCoverage(turn, mcpTools, mcpAbsoluteUrl) + access.note;
  const guardedTools = await toolsOfPerson(turn, mcpTools);
  const agentInstructions = await loadAgentInstructions(turn);
  const instructions = buildInstructionMessages(turn, {
    toolAvailabilityNote,
    moduleTurn,
    agentInstructions,
  });
  const tools = assembleTools(turn, { guardedTools, moduleTurn, agentInstructions, recordEdits });
  const modelMessages = await buildModelMessages(turn);

  const mainCallbacks = createAgentCallbacks("main", conversationId, telemetry, {
    model: options.model,
    budget: turn.budget,
  });
  const onFinish = createOnFinish(turn, mainCallbacks);

  const stream = createTurnStream({
    turn,
    instructions,
    tools,
    modelMessages,
    mainCallbacks,
    onFinish,
  });

  return createUIMessageStreamResponse({ stream });
}
