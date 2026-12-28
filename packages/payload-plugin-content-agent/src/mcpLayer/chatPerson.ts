import { UnauthorizedError, executeAuthStrategies } from "payload";
import type { PayloadRequest } from "payload";
import { PERSON_PROOF, PERSON_PROOF_HEADER, SITE_SCAN, carriedHeaders } from "../personSession.js";
import { CHAT_REQUEST_HEADER } from "../requestOrigin.js";
import type { McpAccessSettings } from "./host.js";

const AUTHORIZATION = "authorization";

const setHeaders = (req: PayloadRequest, value: Headers): void => {
  Object.defineProperty(req, "headers", { value, configurable: true, writable: true });
};

/** The headers of the call with the ones of the person in place of its own. */
function headersOfPerson({ headers }: PayloadRequest, person: Headers): Headers {
  const restored = new Headers(headers);

  restored.delete(AUTHORIZATION);
  for (const [name, value] of person) restored.set(name, value);

  return restored;
}

/** Logs the person in as the site does: a strategy gets the request with their headers. */
async function loginOf(req: PayloadRequest, person: Headers) {
  const key = req.headers.get(AUTHORIZATION);
  const restored = headersOfPerson(req, person);

  setHeaders(req, new Headers(restored));

  try {
    return await executeAuthStrategies({ headers: person, payload: req.payload, req });
  } finally {
    // The access rules and hooks of the site read the request too, for example a tenant cookie. The
    // `authorization` is the MCP key again: it marks the call as one of the chat.
    restored.delete(AUTHORIZATION);
    if (key) restored.set(AUTHORIZATION, key);
    setHeaders(req, restored);
  }
}

function tellChat(req: PayloadRequest, proof: string): void {
  req.responseHeaders = new Headers(req.responseHeaders);
  req.responseHeaders.set(PERSON_PROOF_HEADER, proof);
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
  const { user } = await loginOf(req, carriedHeaders(req.headers));

  tellChat(req, user ? PERSON_PROOF.accepted : PERSON_PROOF.refused);
  if (!user) throw new UnauthorizedError();

  return { ...settings, user };
}
