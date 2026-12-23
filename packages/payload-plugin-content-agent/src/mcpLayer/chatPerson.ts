import { UnauthorizedError, executeAuthStrategies } from "payload";
import type { PayloadRequest } from "payload";
import { SITE_SCAN, carriedHeaders } from "../personSession.js";
import { CHAT_REQUEST_HEADER } from "../requestOrigin.js";
import type { McpAccessSettings } from "./host.js";

// The access rules and hooks of the site read the request, for example a tenant cookie. The
// `authorization` of the call stays: it holds the MCP key, which marks the call as one of the chat.
function restoreRequest(req: PayloadRequest, person: Headers): void {
  const headers = new Headers(req.headers);

  for (const [name, value] of person) if (name !== "authorization") headers.set(name, value);
  Object.defineProperty(req, "headers", { value: headers, configurable: true, writable: true });
}

/**
 * The settings of a chat call: the flags of the MCP key, with the person who chats as the user. The
 * MCP plugin runs its tools as the user of the settings, so Payload itself checks the access rules,
 * runs the hooks and fills the default values for this person.
 */
export async function settingsOfPerson(
  req: PayloadRequest,
  settings: McpAccessSettings
): Promise<McpAccessSettings> {
  if (req.headers.get(CHAT_REQUEST_HEADER) === SITE_SCAN) return settings;
  const person = carriedHeaders(req.headers);
  const { user } = await executeAuthStrategies({ headers: person, payload: req.payload });

  if (!user) throw new UnauthorizedError();
  restoreRequest(req, person);

  return { ...settings, user };
}
