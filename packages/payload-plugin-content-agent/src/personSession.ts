import { AsyncLocalStorage } from "node:async_hooks";
import { CHAT_REQUEST_HEADER } from "./requestOrigin.js";

/**
 * The chat calls the MCP endpoint of the site with the MCP key in `authorization`, and the
 * endpoint runs the call as the person who chats. So each call also carries the headers of their
 * chat request, under names with this prefix: the site logs the person in from them once more, with
 * its own auth strategies.
 */
const PERSON_PREFIX = "x-content-agent-person-";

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
      .map(([name, value]) => [`${PERSON_PREFIX}${name}`, value])
  );

/** The headers of the chat request that a call to the MCP endpoint carries. */
export function carriedHeaders(headers: Headers): Headers {
  const carried = new Headers();

  for (const [name, value] of headers)
    if (name.startsWith(PERSON_PREFIX)) carried.set(name.slice(PERSON_PREFIX.length), value);

  return carried;
}

const currentPerson = new AsyncLocalStorage<Record<string, string>>();

/** Every call to the MCP endpoint inside `run` is a call of this person. */
export const asPerson = <Result>(
  personHeaders: Record<string, string>,
  run: () => Result
): Result => currentPerson.run(personHeaders, run);

const MAX_REDIRECTS = 3;

/**
 * The `fetch` of the MCP client of the chat. All people share one client, so the person belongs to
 * the call and not to the client. The login of the person never follows a redirect to another
 * site: `fetch` takes only the `authorization` header out of such a request.
 */
export const fetchAsPerson: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);

  for (const [name, value] of Object.entries(currentPerson.getStore() ?? {}))
    headers.set(name, value);
  let url = new URL(input instanceof Request ? input.url : input);

  for (let hops = 0; ; hops += 1) {
    const response = await fetch(url, { ...init, headers, redirect: "manual" });
    const location = response.headers.get("location");

    if (response.status < 300 || response.status > 399 || !location) return response;
    const next = new URL(location, url);

    if (next.origin !== url.origin || hops === MAX_REDIRECTS)
      throw new Error(
        `The MCP endpoint ${url.href} redirects to ${next.href}. Set \`mcpUrl\` to the final address.`
      );
    url = next;
  }
};
