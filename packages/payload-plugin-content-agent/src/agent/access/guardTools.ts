import { isDocId, isRecord } from "../../borders.js";
import type { DocId, McpCallOptions, McpTool, PayloadDoc, Where } from "../../borders.js";
import { mcpToolName } from "../mcpNames.js";
import {
  executeMcpWrite,
  mcpDocResult,
  mcpWriteError,
  parseMcpDoc,
  parseMcpFind,
} from "../mcpParse.js";
import type { AccessEntity, AccessOperation } from "./entities.js";
import { readableByBoth } from "./intersect.js";
import type { UserAccess } from "./userAccess.js";

type Params = Record<string, unknown>;

interface GuardedTool {
  access: UserAccess;
  entity: AccessEntity;
  name: string;
  tool: McpTool;
}

const VERBS = [
  ["find", "read"],
  ["create", "create"],
  ["update", "update"],
] as const satisfies ReadonlyArray<readonly ["find" | "create" | "update", AccessOperation]>;

/** The parameters of a Payload MCP write call that are not fields of the document. */
const CALL_PARAMS = new Set([
  "id",
  "depth",
  "draft",
  "fallbackLocale",
  "locale",
  "overrideLock",
  "select",
  "where",
]);

/** The parameters that shape an answer: the person's own view is read with the same ones. */
const VIEW_PARAMS = ["depth", "draft", "locale", "fallbackLocale", "select", "populate", "joins"];

const LIST_LIMIT = 10;

const textResult = (text: string) => ({ content: [{ type: "text" as const, text }] });
const errorResult = (text: string) => ({ ...textResult(text), isError: true });

function declaredParams({ inputSchema }: McpTool): Record<string, unknown> | null {
  const declared = isRecord(inputSchema) ? (inputSchema.jsonSchema ?? inputSchema) : undefined;
  const properties = isRecord(declared) ? declared.properties : undefined;

  return isRecord(properties) && Object.keys(properties).length ? properties : null;
}

/** The server drops a parameter that its tool does not declare. */
function viewOptions(tool: McpTool, params: Params): Params {
  const declared = declaredParams(tool);

  return {
    depth: 0,
    ...Object.fromEntries(
      VIEW_PARAMS.filter(
        (name) => params[name] !== undefined && (!declared || name in declared)
      ).map((name) => [name, params[name]])
    ),
  };
}

const run = ({ name, tool }: GuardedTool, params: Params, options: McpCallOptions): unknown => {
  if (!tool.execute) throw new Error(`MCP tool "${name}" cannot be executed.`);

  return tool.execute(params, options);
};

/** One document or global as the person reads it. Null when they cannot read it. */
async function viewOf(
  { access: { payload, user }, entity: { target } }: GuardedTool,
  id: DocId | undefined,
  options: Params
): Promise<object | null> {
  const asPerson = { ...options, overrideAccess: false, user };

  if (target.global) return payload.findGlobal({ slug: target.global, ...asPerson });

  return id === undefined
    ? null
    : payload.findByID({
        collection: target.collection ?? "",
        id,
        disableErrors: true,
        ...asPerson,
      });
}

const unknownAnswer = ({ name }: GuardedTool) =>
  errorResult(
    `Error: the site's tool "${name}" answered in a form that cannot be compared with what the person in this chat may read, so its answer is not shown. Read the content with readDocument or listDocuments.`
  );

const wantsMore = ({ depth, populate, joins }: Params): boolean =>
  (typeof depth === "number" && depth > 0) || populate !== undefined || joins !== undefined;

async function readOne(guarded: GuardedTool, params: Params, options: McpCallOptions) {
  const { access, entity, tool } = guarded;
  const id = isDocId(params.id) ? params.id : undefined;

  if (!wantsMore(params) && (await access.readsAll(entity, id)))
    return run(guarded, params, options);
  const view = await viewOf(guarded, id, viewOptions(tool, params));

  if (!view)
    return textResult(
      `Error: Document with ID "${String(id)}" not found in collection "${entity.slug}"`
    );
  const result = await run(guarded, params, options);

  if (mcpWriteError(result)) return result;
  const doc = parseMcpDoc(result);

  if (!doc || (id !== undefined && String(doc.id) !== String(id))) return unknownAnswer(guarded);

  return textResult(
    `${entity.target.global ? "Global" : "Resource from collection"} "${entity.slug}":\n${JSON.stringify(readableByBoth(doc, view))}`
  );
}

function whereOf(value: unknown): Where | undefined {
  if (typeof value !== "string") return isRecord(value) ? (value as Where) : undefined;
  if (!value.trim()) return undefined;

  return JSON.parse(value) as Where;
}

/** The same call for exactly these documents. A tool that takes no `where` runs as it is. */
function narrowed(tool: McpTool, params: Params, ids: DocId[]): Params {
  const declared = declaredParams(tool);

  if (declared && !("where" in declared)) return params;
  const where = { id: { in: ids } };
  const takesObject = isRecord(declared?.where) && declared.where.type === "object";

  return {
    ...params,
    where: takesObject ? where : JSON.stringify(where),
    page: 1,
    limit: ids.length,
  };
}

function listResult(slug: string, docs: PayloadDoc[], counts: Params) {
  const head = `Collection: "${slug}"\nTotal: ${String(counts.totalDocs)} documents\nPage: ${String(counts.page)} of ${String(counts.totalPages)}\n`;

  return textResult(
    head + docs.map((doc) => `\n\`\`\`json\n${JSON.stringify(doc)}\n\`\`\``).join("")
  );
}

// The person's own list decides which documents the answer has and how many there are. The MCP
// tool is then asked for these documents only, so the answer holds what both may read.
async function readList(guarded: GuardedTool, params: Params, options: McpCallOptions) {
  const { access, entity, tool } = guarded;

  if (!wantsMore(params) && (await access.readsAll(entity))) return run(guarded, params, options);
  const { limit = LIST_LIMIT, page = 1, sort, where } = params;

  try {
    const own = await access.payload.find({
      collection: entity.slug,
      ...viewOptions(tool, params),
      limit: Number(limit),
      page: Number(page),
      ...(typeof sort === "string" ? { sort } : {}),
      ...(where === undefined ? {} : { where: whereOf(where) }),
      overrideAccess: false,
      user: access.user,
    });
    const counts = { totalDocs: own.totalDocs, page: own.page ?? 1, totalPages: own.totalPages };

    if (!own.docs.length) return listResult(entity.slug, [], counts);
    const result = await run(
      guarded,
      narrowed(
        tool,
        params,
        own.docs.map((doc) => doc.id)
      ),
      options
    );

    if (mcpWriteError(result)) return result;
    const answered = new Map(parseMcpFind(result).docs.map((doc) => [String(doc.id), doc]));
    const docs = own.docs.flatMap((view) => {
      const doc = answered.get(String(view.id));

      return doc ? [readableByBoth(doc, view)] : [];
    });

    return listResult(entity.slug, docs, counts);
  } catch (err) {
    return errorResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** The saved document, without what the person cannot read. */
async function savedAnswer(guarded: GuardedTool, params: Params, result: unknown) {
  const { access, entity, tool } = guarded;

  if (mcpWriteError(result)) return result;
  const doc = parseMcpDoc(result);
  const id = isDocId(params.id) ? params.id : doc?.id;

  if (!wantsMore(params) && (await access.readsAll(entity, id))) return result;
  if (!doc) return textResult("Saved.");
  const view = await viewOf(guarded, id, viewOptions(tool, params));

  return mcpDocResult(view ? readableByBoth(doc, view) : { id });
}

async function write(
  guarded: GuardedTool,
  operation: "create" | "update",
  params: Params,
  options: McpCallOptions
) {
  const { access, entity } = guarded;
  const id = isDocId(params.id) ? params.id : undefined;
  const fields = Object.fromEntries(
    Object.entries(params).filter(([name]) => !CALL_PARAMS.has(name))
  );
  const data = structuredClone(fields);

  if (operation === "update" && id === undefined && entity.target.collection) {
    if (!(await access.updatesAll(entity, data)))
      return errorResult(
        `Error: Nothing was written: the role of the person in this chat limits what they may update in collection "${entity.slug}", so ${guarded.name} takes one document at a time. Send its \`id\`.`
      );
  } else {
    const locale = typeof params.locale === "string" ? params.locale : undefined;
    const refused = await access.writeRefusal(operation, entity.target, { id, data, locale });

    if (refused) return errorResult(refused);
  }

  // The retry without row ids sends the checked data, not the data of the caller.
  const result = await executeMcpWrite(
    (input, callOptions) => run(guarded, input, callOptions),
    { ...params, ...data },
    options
  );

  return savedAnswer(guarded, params, result);
}

function guardedExecute(guarded: GuardedTool, operation: AccessOperation): McpTool["execute"] {
  return async (params, options) => {
    if (operation !== "read") return write(guarded, operation, params, options);

    return isDocId(params.id) || guarded.entity.target.global
      ? readOne(guarded, params, options)
      : readList(guarded, params, options);
  };
}

interface Match {
  operation: AccessOperation;
  entities: AccessEntity[];
}

function matchOf(access: UserAccess, name: string): Match | null {
  const lower = name.toLowerCase();

  for (const [verb, operation] of VERBS) {
    const entities = access.entities.filter(({ slug }) => mcpToolName(verb, slug) === lower);

    if (entities.length) return { operation, entities };
  }

  return null;
}

async function hasNoLimits(
  access: UserAccess,
  entity: AccessEntity,
  operation: AccessOperation
): Promise<boolean> {
  if (!(await access.readsAll(entity))) return false;
  if (operation === "read") return true;

  return operation === "update"
    ? access.updatesAll(entity, {})
    : !entity.createRules && access.allows("create", entity.target);
}

async function offeredEntity(
  access: UserAccess,
  { operation, entities }: Match
): Promise<AccessEntity | null> {
  const [entity] = entities;

  // Two slugs can give one tool name. The tool does not say which one it serves.
  if (entities.length > 1) {
    const free = await Promise.all(entities.map((entry) => hasNoLimits(access, entry, operation)));

    return free.every(Boolean) ? entity : null;
  }

  // Only Payload can match a global with the condition of a rule. The document layer writes it.
  if (operation === "update" && entity.target.global && access.allowsSome("update", entity.target))
    return null;

  return access.allows("read", entity.target) && access.allows(operation, entity.target)
    ? entity
    : null;
}

/** Whether the site lets the person of the request call a tool that is no content tool. */
export type ToolRule = (toolName: string) => Promise<boolean>;

/**
 * The MCP tools as the person of the request may use them. The server runs every tool with the
 * rights of the API key, so each call of a content tool is checked against the CMS access of the
 * person first: it runs only when both allow it. A tool that they cannot use is left out. Every
 * other tool of the site follows the rule of the site.
 */
export async function guardMcpTools<Tool extends McpTool>(
  mcpTools: Record<string, Tool>,
  access: UserAccess,
  mayCall: ToolRule
): Promise<Record<string, Tool>> {
  const offered = await Promise.all(
    Object.entries(mcpTools).map(async ([name, tool]): Promise<Array<[string, Tool]>> => {
      // The agent offers no delete tool; `wrapMcpTools` reports the ones the key has.
      if (name.toLowerCase().startsWith("delete")) return [[name, tool]];
      const match = matchOf(access, name);

      if (!match) return (await mayCall(name)) ? [[name, tool]] : [];
      const entity = await offeredEntity(access, match);

      if (!entity || typeof tool.execute !== "function") return entity ? [[name, tool]] : [];
      const execute = guardedExecute({ access, entity, name, tool }, match.operation);

      return [[name, { ...tool, execute }]];
    })
  );

  return Object.fromEntries(offered.flat());
}
