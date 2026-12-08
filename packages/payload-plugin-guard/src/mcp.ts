import { APIError, type Config, type PayloadRequest } from "payload";
import { z } from "zod";

import { assertBooted } from "./boot";
import { GuardError } from "./errors";
import { isRefusal, logRefusal, reasonOf } from "./log";
import { type Caller, caller } from "./localApi";
import type { Gate } from "./predicates";
import { principalOf } from "./principal";
import { assertUnbranded } from "./request";

const MCP_PLUGIN = "@payloadcms/plugin-mcp";
const MCP_KEYS_COLLECTION = "payload-mcp-api-keys";
const GET_SKILL = "getSkill";
const MAX_SKILL_NAME = 64;

export interface ToolDefinition<TCaps extends string, I> {
  name: string;
  capability: TCaps;
  description: string;
  parameters: z.ZodRawShape;
  input: (raw: unknown) => I;
  handler: (args: { input: I; caller: Caller; req: PayloadRequest }) => Promise<unknown>;
}

export interface SkillDefinition {
  description: string;
  body: string;
}

interface McpTool {
  name: string;
  description: string;
  parameters: z.ZodRawShape;
  handler: (
    args: Record<string, unknown>,
    req: PayloadRequest
  ) => Promise<{ content: { type: "text"; text: string }[]; isError?: boolean }>;
}

interface McpOptions {
  mcp?: { tools?: McpTool[]; serverOptions?: { instructions?: string } };
}

const answer = (value: unknown, isError = false) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
  ...(isError ? { isError: true } : {}),
});

const publicError = (error: unknown) => {
  if (error instanceof GuardError) {
    return error.publicMessage;
  }
  if (isRefusal(error)) {
    return "Forbidden";
  }
  return error instanceof APIError && error.status === 404
    ? "Not found"
    : "The tool failed. Try again later.";
};

const holdsMcpGrant = async (req: PayloadRequest, gate: Gate) => {
  assertBooted(req.payload.config, "a guarded MCP tool");
  const principal = await principalOf(req);
  return (
    principal.kind === "panel" && principal.channel === "mcp" && (await gate({ req })) === true
  );
};

export const buildTool = <TCaps extends string, I>(
  plugin: string,
  definition: ToolDefinition<TCaps, I>,
  gate: Gate
): McpTool => {
  const name = `${plugin}_${definition.name}`;
  return {
    name,
    description: definition.description,
    parameters: definition.parameters,
    handler: async (args, req) => {
      const { capability } = definition;
      if (!(await holdsMcpGrant(req, gate))) {
        await logRefusal(req, { plugin, status: 403, reason: "capability", capability });
        return answer({ error: "Forbidden" }, true);
      }
      try {
        const input = definition.input(args);
        const result = await definition.handler({ input, caller: caller(req), req });
        assertUnbranded(result);
        return answer(result);
      } catch (error) {
        if (isRefusal(error)) {
          await logRefusal(req, {
            plugin,
            status: error.status,
            reason: reasonOf(error),
            capability,
          });
        } else if (!(error instanceof APIError && error.status < 500)) {
          req.payload.logger.error({ err: error }, `[guard] the MCP tool ${name} failed`);
        }
        return answer({ error: publicError(error) }, true);
      }
    },
  };
};

const skillsByServer = new WeakMap<McpOptions, Map<string, SkillDefinition>>();
const guardToolNames = new WeakMap<McpOptions, Set<string>>();

const getSkillTool = (skills: Map<string, SkillDefinition>): McpTool => ({
  name: GET_SKILL,
  description:
    "Returns the instructions for one plugin of this CMS. Call it before you use that plugin's tools.",
  parameters: { name: z.string().max(MAX_SKILL_NAME) },
  handler: async ({ name }) => {
    const skill = typeof name === "string" ? skills.get(name) : undefined;
    return skill
      ? { content: [{ type: "text", text: skill.body }] }
      : answer({ error: "Unknown skill", skills: [...skills.keys()] }, true);
  },
});

const mcpOptionsOf = (config: Config) =>
  (
    config.plugins?.find((plugin) => (plugin as { slug?: string }).slug === MCP_PLUGIN) as
      | { options?: McpOptions }
      | undefined
  )?.options;

const mcpSectionOf = (options: McpOptions) => {
  options.mcp ??= {};
  return options.mcp;
};

const addTool = (options: McpOptions, tool: McpTool) => {
  const mcp = mcpSectionOf(options);
  mcp.tools ??= [];
  const ownNames = guardToolNames.get(options) ?? new Set<string>();
  guardToolNames.set(options, ownNames);
  const index = mcp.tools.findIndex((existing) => existing.name === tool.name);
  if (index === -1) {
    mcp.tools.push(tool);
  } else if (ownNames.has(tool.name)) {
    mcp.tools[index] = tool;
  } else {
    throw new Error(`[guard] ${MCP_PLUGIN} already has a tool named "${tool.name}"`);
  }
  ownNames.add(tool.name);
};

const addInstruction = (options: McpOptions, line: string) => {
  const mcp = mcpSectionOf(options);
  mcp.serverOptions ??= {};
  const { instructions } = mcp.serverOptions;
  if (!instructions?.split("\n").includes(line)) {
    mcp.serverOptions.instructions = [instructions, line].filter(Boolean).join("\n");
  }
};

const registerSkill = (options: McpOptions, plugin: string, skill: SkillDefinition) => {
  const skills = skillsByServer.get(options) ?? new Map<string, SkillDefinition>();
  skillsByServer.set(options, skills);
  skills.set(plugin, skill);
  addTool(options, getSkillTool(skills));
  addInstruction(
    options,
    `Plugin skills: before you use a plugin's tools, call ${GET_SKILL} with the plugin's name and follow what it returns.`
  );
  addInstruction(options, `- ${plugin}: ${skill.description}`);
};

export const contributeToMcp = (
  config: Config,
  plugin: string,
  tools: readonly McpTool[],
  skill: SkillDefinition | undefined
) => {
  if (tools.length === 0 && !skill) {
    return;
  }
  const options = mcpOptionsOf(config);
  if (!options) {
    return;
  }
  if (config.collections?.some((collection) => collection.slug === MCP_KEYS_COLLECTION)) {
    throw new Error(
      `[guard] ${plugin}: the plugin must run before ${MCP_PLUGIN} to add its MCP tools`
    );
  }
  for (const tool of tools) {
    addTool(options, tool);
  }
  if (skill) {
    registerSkill(options, plugin, skill);
  }
};
