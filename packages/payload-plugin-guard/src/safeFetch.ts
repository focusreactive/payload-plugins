import { lookup } from "node:dns/promises";
import { BlockList, isIP, type LookupFunction } from "node:net";

import { Agent } from "undici";

import { GuardError } from "./errors";

const PRIVATE_IPV4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
];

const PRIVATE_IPV6 = [
  "::/96",
  "64:ff9b::/96",
  "64:ff9b:1::/48",
  "100::/64",
  "2001::/32",
  "2001:db8::/32",
  "2002::/16",
  "fc00::/7",
  "fe80::/10",
  "fec0::/10",
  "ff00::/8",
];

const privateRanges = new BlockList();
for (const range of PRIVATE_IPV4) {
  const [network, prefix] = range.split("/");
  privateRanges.addSubnet(network as string, Number(prefix), "ipv4");
}
for (const range of PRIVATE_IPV6) {
  const [network, prefix] = range.split("/");
  privateRanges.addSubnet(network as string, Number(prefix), "ipv6");
}

const isPrivateAddress = (address: string) =>
  privateRanges.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");

const addressesOf = async (hostname: string) =>
  isIP(hostname)
    ? [hostname]
    : (await lookup(hostname, { all: true, verbatim: true })).map((entry) => entry.address);

export interface PrivateHosts {
  hosts: readonly string[];
  reason: string;
}

export interface SafeFetchInit extends RequestInit {
  allowedHosts: readonly string[];
  privateHosts?: PrivateHosts;
  timeoutMs?: number;
  maxBytes?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const MIN_REASON_LENGTH = 10;

const bare = (host: string) => host.replace(/^\[(.*)\]$/u, "$1").toLowerCase();

const sameHost = (a: string, b: string) => bare(a) === bare(b);

const checkPrivateHosts = (allowedHosts: readonly string[], privateHosts?: PrivateHosts) => {
  if (!privateHosts) {
    return [];
  }
  if (
    typeof privateHosts.reason !== "string" ||
    privateHosts.reason.trim().length < MIN_REASON_LENGTH
  ) {
    throw new TypeError(
      "[guard] safeFetch privateHosts needs a reason that says why these hosts may resolve to private addresses"
    );
  }
  const unlisted = privateHosts.hosts.filter(
    (host) => !allowedHosts.some((allowed) => sameHost(allowed, host))
  );
  if (unlisted.length > 0) {
    throw new TypeError(
      `[guard] safeFetch privateHosts must also be in allowedHosts: ${unlisted.join(", ")}`
    );
  }
  return privateHosts.hosts;
};

const timeoutOf = (timeoutMs: number) => {
  if (!(Number.isFinite(timeoutMs) && timeoutMs > 0)) {
    throw new TypeError("[guard] safeFetch timeoutMs must be a positive number of milliseconds");
  }
  return AbortSignal.timeout(timeoutMs);
};

const pinnedLookup =
  (addresses: readonly string[]): LookupFunction =>
  (_hostname, options, callback) => {
    const entries = addresses
      .map((address) => ({ address, family: isIP(address) }))
      .filter((entry) => !options.family || entry.family === options.family);
    const [first] = entries;
    if (!first) {
      callback(
        Object.assign(new Error("[guard] no checked address of this family"), {
          code: "ENOTFOUND",
        }),
        "",
        0
      );
    } else if (options.all) {
      callback(null, entries);
    } else {
      callback(null, first.address, first.family);
    }
  };

const assertPinnable = () => {
  if (process.versions.bun) {
    throw new TypeError(
      "[guard] safeFetch cannot pin the connection to the checked addresses under the bun runtime; run the server on Node"
    );
  }
};

const limitBody = (response: Response, maxBytes: number) => {
  const tooLarge = () => new GuardError(413, "The response is too large");
  if (Number(response.headers.get("content-length")) > maxBytes) {
    void response.body?.cancel();
    throw tooLarge();
  }
  if (!response.body) {
    return response;
  }
  let received = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > maxBytes) {
        controller.error(tooLarge());
        return;
      }
      controller.enqueue(chunk);
    },
  });
  return new Response(response.body.pipeThrough(counter), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
};

export const safeFetch = async (
  url: string | URL,
  {
    allowedHosts,
    privateHosts,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes,
    signal,
    ...init
  }: SafeFetchInit
): Promise<Response> => {
  assertPinnable();
  const mayBePrivate = checkPrivateHosts(allowedHosts, privateHosts);
  const timeout = timeoutOf(timeoutMs);
  const target = new URL(url);
  const hostname = bare(target.hostname);
  const allowed = allowedHosts.some((host) => sameHost(host, hostname));
  if (!(allowed && (target.protocol === "https:" || target.protocol === "http:"))) {
    throw new GuardError(400, "This URL is not allowed");
  }
  const addresses = await addressesOf(hostname);
  const privateAllowed = mayBePrivate.some((host) => sameHost(host, hostname));
  if (addresses.length === 0 || (!privateAllowed && addresses.some(isPrivateAddress))) {
    throw new GuardError(400, "This URL is not allowed");
  }
  const pinned = new Agent({ connect: { lookup: pinnedLookup(addresses) } });
  const pinnedInit: RequestInit & { dispatcher: Agent } = {
    ...init,
    dispatcher: pinned,
    redirect: "manual",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  };
  try {
    // security-allow server-fetch: this is safeFetch itself, connecting only to the addresses checked above
    const response = await fetch(target, pinnedInit);
    return maxBytes === undefined ? response : limitBody(response, maxBytes);
  } finally {
    void pinned.close();
  }
};
