import { APIError, type Config, type PayloadRequest } from "payload";
import { z } from "zod";

import { holdsCapability } from "./capability";
import { GuardError } from "./errors";
import { isRefusal, logRefusal, reasonOf } from "./log";
import { type Caller, caller } from "./localApi";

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

export const buildTool = <TCaps extends string, I>(
  plugin: string,
  definition: ToolDefinition<TCaps, I>
): McpTool => {
  const name = `${plugin}_${definition.name}`;
  return {
    name,
    description: definition.description,
    parameters: definition.parameters,
    handler: async (args, req) => {
      const { capability } = definition;
      if (!(await holdsCapability(req, { plugin, capability, channels: ["mcp"] }))) {
        await logRefusal(req, { plugin, status: 403, reason: "capability", capability });
        return answer({ error: "Forbidden" }, true);
      }
      try {
        const input = definition.input(args);
        return answer(await definition.handler({ input, caller: caller(req), req }));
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

const addInstruction = (options: McpOptions, line: string) => {
  options.mcp ??= {};
  options.mcp.serverOptions ??= {};
  const { instructions } = options.mcp.serverOptions;
  options.mcp.serverOptions.instructions = [instructions, line].filter(Boolean).join("\n");
};

const registerSkill = (options: McpOptions, plugin: string, skill: SkillDefinition) => {
  let skills = skillsByServer.get(options);
  if (!skills) {
    skills = new Map();
    skillsByServer.set(options, skills);
    options.mcp?.tools?.push(getSkillTool(skills));
    addInstruction(
      options,
      `Plugin skills: before you use a plugin's tools, call ${GET_SKILL} with the plugin's name and follow what it returns.`
    );
  }
  skills.set(plugin, skill);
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
  options.mcp ??= {};
  options.mcp.tools ??= [];
  options.mcp.tools.push(...tools);
  if (skill) {
    registerSkill(options, plugin, skill);
  }
};
