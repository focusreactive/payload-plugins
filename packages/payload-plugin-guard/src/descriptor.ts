import type { Gate } from "./predicates";

export const GUARD_KEY = "@focus-reactive/payload-plugin-guard";

export type CollectionOperation = "create" | "read" | "update" | "delete";
export type GlobalOperation = "read" | "update";

export const MCP_KEY = "mcp";
export const MCP_ALL = "all";

export interface PluginDescriptor {
  name: string;
  capabilities: readonly string[];
  access: Record<string, Gate>;
  mcp: Record<string, Gate>;
  gates: Record<string, Gate>;
  locked: {
    collections: Record<string, readonly CollectionOperation[]>;
    globals: Record<string, readonly GlobalOperation[]>;
  };
}

export const descriptorsOf = (config: { custom?: Record<string, unknown> }): PluginDescriptor[] =>
  (config.custom?.[GUARD_KEY] as { plugins?: PluginDescriptor[] } | undefined)?.plugins ?? [];
