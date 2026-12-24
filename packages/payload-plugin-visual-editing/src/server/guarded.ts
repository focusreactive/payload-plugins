import type { Guard } from "@focus-reactive/payload-plugin-guard";

export const PLUGIN_NAME = "visual-editing";

export const CAPABILITIES = ["preview", "editInline"] as const;

export type VisualEditingGuard = Guard<(typeof CAPABILITIES)[number]>;

export type RegisterEndpoint = (guard: VisualEditingGuard) => void;

const PLUGIN_PREFIX = `/${PLUGIN_NAME}`;

export const pathInPlugin = (path: string): string => path.slice(PLUGIN_PREFIX.length);
