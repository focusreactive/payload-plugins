import type { TranslatorChannel } from "../../../types/TranslatorAccess.types.js";

/**
 * Payload names the panel's own strategy `local-jwt` and the key strategy `api-key`; its MCP plugin
 * names a third. Everything else belongs to a host or to a release later than this one, and is
 * reported as such rather than guessed at — a `Map` rather than an object so a strategy named after
 * a member of `Object.prototype` cannot answer with a function.
 */
const NAMED_BY_PAYLOAD = new Map<string, TranslatorChannel>([
  ["local-jwt", "session"],
  ["api-key", "api-key"],
  ["mcp-api-key", "mcp"],
]);

export function channelOf(strategy: string | undefined): TranslatorChannel {
  return NAMED_BY_PAYLOAD.get(strategy ?? "") ?? "other";
}
