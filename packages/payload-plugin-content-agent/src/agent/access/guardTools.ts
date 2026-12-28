import { isDocId } from "../../borders.js";
import type { McpCallOptions, McpTool } from "../../borders.js";
import { mcpToolName } from "../mcpNames.js";
import { fitNulls, takesNumberId } from "../mcpNulls.js";
import { executeMcpWrite, mcpWriteError, parseMcpDoc } from "../mcpParse.js";
import type { AccessEntity, AccessOperation } from "./entities.js";
import { holdsSessions, resultWithoutSessions } from "./loginSessions.js";
import { storedId } from "./personRequest.js";
import type { UserAccess } from "./userAccess.js";
import type { WriteOperation } from "./writeRules.js";

type Params = Record<string, unknown>;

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

const isField = ([param]: [string, unknown]): boolean => !CALL_PARAMS.has(param);

const errorResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true,
});

interface GuardedWrite {
  access: UserAccess;
  entity: AccessEntity;
  operation: WriteOperation;
  name: string;
  tool: McpTool;
  execute: NonNullable<McpTool["execute"]>;
}

const hasFieldRules = ({ readRules, createRules, updateRules }: AccessEntity): boolean =>
  readRules || createRules || updateRules;

async function write(guarded: GuardedWrite, params: Params, options: McpCallOptions) {
  const { access, entity, operation, name, tool, execute } = guarded;
  const { target, slug } = entity;
  // A model often sends a number as a text, and the rules of a site compare the id by its type.
  const id = storedId(
    access.payload,
    target.collection,
    isDocId(params.id) ? params.id : undefined
  );
  const locale = typeof params.locale === "string" ? params.locale : undefined;
  const fields = Object.fromEntries(Object.entries(params).filter(isField));
  const call = {
    ...Object.fromEntries(Object.entries(params).filter((entry) => !isField(entry))),
    ...(typeof id === "number" && takesNumberId(tool) ? { id } : {}),
  };

  // The values that the person cannot see are kept document by document.
  if (operation === "update" && id === undefined && target.collection && hasFieldRules(entity))
    return errorResult(
      `Error: Nothing was written: the site has access rules for fields of collection "${slug}", so ${name} takes one document at a time. Send its \`id\`.`
    );
  const fitted = await access.fitWrite(operation, target, { id, locale, data: fields });

  if ("refused" in fitted) return errorResult(fitted.refused);
  // A value that went back to its place can be a `null` that the tool does not take in a row.
  const { input } = fitNulls(tool, fitted.data);

  const result = await executeMcpWrite(execute, { ...call, ...input }, options);
  const failure = mcpWriteError(result);

  if (failure) {
    const refused = await access.writeRefusal(operation, target, { id, locale, data: fitted.data });

    return refused ? errorResult(refused) : result;
  }

  const saved = fitted.leftOut.length ? parseMcpDoc(result) : null;

  if (saved) access.noteSaved(target, { id: saved.id, locale }, saved);

  return result;
}

/** The same tool, whose answers hold no login session of an account. */
function withoutLogins<Tool extends McpTool>(tool: Tool): Tool {
  const { execute } = tool;

  return typeof execute === "function"
    ? {
        ...tool,
        execute: async (...args: Parameters<typeof execute>) =>
          resultWithoutSessions(await execute(...args)),
      }
    : tool;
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

const camelCase = (slug: string): string =>
  slug
    .replace(/[-_\s]+(.)?/gu, (_all, char?: string) => char?.toUpperCase() ?? "")
    .replace(/^./u, (char) => char.toLowerCase());

/**
 * The Payload MCP plugin builds a wrong name for a slug that starts with a separator: for `_vault`
 * it makes `find_ault`. The agent reads and writes such a collection without the tool.
 */
const isMisnamed = (access: UserAccess, name: string): boolean =>
  access.entities.some(
    ({ slug }) =>
      /^[-_\s]/u.test(slug) &&
      VERBS.some(([verb]) => name === `${verb}${slug.charAt(0)}${camelCase(slug).slice(1)}`)
  );

function offeredEntity(access: UserAccess, { operation, entities }: Match): AccessEntity | null {
  const isOpen = ({ target }: AccessEntity) =>
    access.allows("read", target) && access.allows(operation, target);

  // Two slugs can give one tool name. The tool does not say which one it serves.
  return entities.every(isOpen) && (entities.length === 1 || !entities.some(hasFieldRules))
    ? entities[0]
    : null;
}

/** Whether the site lets the person of the request call a tool that is no content tool. */
export type ToolRule = (toolName: string) => Promise<boolean>;

export interface GuardOptions {
  mayCall: ToolRule;
  /**
   * The MCP endpoint runs a chat call as the person. Without it the content tools of the endpoint
   * would run as the user of the key, so the agent does not get them: the Local API reads and
   * writes as the person.
   */
  runsAsPerson: boolean;
}

/**
 * The MCP tools as the person of the request may use them. The endpoint runs each call as this
 * person, so Payload checks the access rules. A tool that the rules close is left out, a write
 * keeps the values that the person cannot see, and a refusal says what they can access. Every
 * other tool of the site follows the rule of the site.
 */
export async function guardMcpTools<Tool extends McpTool>(
  mcpTools: Record<string, Tool>,
  access: UserAccess,
  { mayCall, runsAsPerson }: GuardOptions
): Promise<Record<string, Tool>> {
  const offered = await Promise.all(
    Object.entries(mcpTools).map(async ([name, siteTool]): Promise<Array<[string, Tool]>> => {
      // The agent offers no delete tool; `wrapMcpTools` reports the ones the key has.
      if (name.toLowerCase().startsWith("delete")) return [[name, siteTool]];
      if (isMisnamed(access, name)) return [];
      const match = matchOf(access, name);

      if (!match) return (await mayCall(name)) ? [[name, siteTool]] : [];
      const entity = runsAsPerson ? offeredEntity(access, match) : null;

      if (!entity) return [];
      const { operation } = match;
      const tool = holdsSessions(access.payload, entity.target.collection)
        ? withoutLogins(siteTool)
        : siteTool;
      const { execute } = tool;

      if (operation === "read" || typeof execute !== "function") return [[name, tool]];

      return [
        [
          name,
          {
            ...tool,
            execute: (params: Params, options: McpCallOptions) =>
              write({ access, entity, operation, name, tool, execute }, params, options),
          },
        ],
      ];
    })
  );

  return Object.fromEntries(offered.flat());
}
