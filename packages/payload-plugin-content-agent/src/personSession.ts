import { AsyncLocalStorage } from "node:async_hooks";
import { McpSetupError } from "./agent/mcpSetupError.js";
import { CHAT_REQUEST_HEADER } from "./requestOrigin.js";

/**
 * The chat calls the MCP endpoint of the site with the MCP key in `authorization`, and the
 * endpoint runs the call as the person who chats. So each call also carries the headers of their
 * chat request: the site logs the person in from them once more, with its own auth strategies. They
 * have names with this prefix. Only the cookie keeps its own name, because a strategy can read it
 * from the current request of the framework, and the call has no other cookie.
 */
const PERSON_PREFIX = "x-content-agent-person-";
const COOKIE = "cookie";

/**
 * The header with which the MCP endpoint tells the chat whom it runs the call as. Without it a call
 * could run with the rights of the key, and nobody would see it: a proxy can drop the headers of
 * the person, and `mcpUrl` can lead to a site that does not know them.
 */
export const PERSON_PROOF_HEADER = "x-content-agent-as-person";

export const PERSON_PROOF = { accepted: "1", refused: "0" } as const;

/** The value of the chat header for the init scan, which reads with the rights of the key. */
export const SITE_SCAN = "site-scan";

// They describe the connection and the body of the chat request, not the person.
const CONNECTION_HEADERS = new Set([
  "accept",
  "accept-encoding",
  "connection",
  "expect",
  "keep-alive",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const isPersonal = (name: string): boolean =>
  !CONNECTION_HEADERS.has(name) &&
  !name.startsWith("content-") &&
  !name.startsWith("proxy-") &&
  !name.startsWith(PERSON_PREFIX) &&
  name !== CHAT_REQUEST_HEADER;

/** The headers of a chat request, in the form in which a call to the MCP endpoint carries them. */
export const personHeadersOf = (headers: Headers | undefined): Record<string, string> =>
  Object.fromEntries(
    [...(headers ?? new Headers())]
      .filter(([name]) => isPersonal(name))
      .map(([name, value]) => [name === COOKIE ? COOKIE : `${PERSON_PREFIX}${name}`, value])
  );

/** The headers of the chat request that a call to the MCP endpoint carries. */
export function carriedHeaders(headers: Headers): Headers {
  const carried = new Headers();

  for (const [name, value] of headers)
    if (name === COOKIE) carried.set(name, value);
    else if (name.startsWith(PERSON_PREFIX)) carried.set(name.slice(PERSON_PREFIX.length), value);

  return carried;
}

/** The person of a call to the MCP endpoint. */
export interface CallPerson {
  headers: Record<string, string>;
  /** The endpoint has to say that it runs the call as this person. */
  needsProof: boolean;
}

const currentPerson = new AsyncLocalStorage<CallPerson>();

/** Every call to the MCP endpoint inside `run` is a call of this person. */
export const asPerson = <Result>(person: CallPerson, run: () => Result): Result =>
  currentPerson.run(person, run);

const NOT_AS_PERSON =
  "does not say that it runs the calls of the chat as the person who chats, so the agent did not use it. The endpoint has to belong to this site and run the same version of the content agent plugin. A proxy in front of it has to pass every header that starts with `x-content-agent-`, in the request and in the answer. When the site sets its own `overrideAuth`, pass it to `withContentAgent` inside the options.";

const LOGIN_REFUSED =
  "accepts the MCP API key but not the login of the person who chats. The endpoint has to belong to this site, because it logs the person in once more. A proxy in front of it has to pass the cookie and every header that starts with `x-content-agent-`. When both are right, the login of the person has ended: they have to log in again.";

/** Stops when the endpoint does not run the call as the person. */
function checkPerson(url: URL, { ok, status, headers }: Response): void {
  const proof = headers.get(PERSON_PROOF_HEADER);
  const problem =
    status === 401 && proof === PERSON_PROOF.refused
      ? LOGIN_REFUSED
      : ok && proof !== PERSON_PROOF.accepted
        ? NOT_AS_PERSON
        : null;

  if (problem) throw new McpSetupError(`The MCP endpoint ${url.href} ${problem}`);
}

const MAX_REDIRECTS = 3;

/**
 * The `fetch` of the MCP client of the chat. All people share one client, so the person belongs to
 * the call and not to the client. The login of the person never follows a redirect to another
 * site: `fetch` takes only the `authorization` header out of such a request.
 */
export const fetchAsPerson: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);
  const person = currentPerson.getStore();

  for (const [name, value] of Object.entries(person?.headers ?? {})) headers.set(name, value);
  let url = new URL(input instanceof Request ? input.url : input);

  for (let hops = 0; ; hops += 1) {
    // security-allow server-fetch: only the mcpUrl of the developer, never another origin
    const response = await fetch(url, { ...init, headers, redirect: "manual" });
    const location = response.headers.get("location");

    if (response.status < 300 || response.status > 399 || !location) {
      if (person?.needsProof) checkPerson(url, response);

      return response;
    }

    const next = new URL(location, url);

    if (next.origin !== url.origin || hops === MAX_REDIRECTS)
      throw new Error(
        `The MCP endpoint ${url.href} redirects to ${next.href}. Set \`mcpUrl\` to the final address.`
      );
    url = next;
  }
};
