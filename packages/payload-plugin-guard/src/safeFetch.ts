import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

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
  "::/127",
  "64:ff9b::/96",
  "100::/64",
  "2001:db8::/32",
  "fc00::/7",
  "fe80::/10",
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

export interface SafeFetchInit extends RequestInit {
  allowedHosts: readonly string[];
}

export const safeFetch = async (
  url: string | URL,
  { allowedHosts, ...init }: SafeFetchInit
): Promise<Response> => {
  const target = new URL(url);
  const hostname = target.hostname.replace(/^\[(.*)\]$/u, "$1").toLowerCase();
  const allowed = allowedHosts.some((host) => host.toLowerCase() === hostname);
  if (!(allowed && (target.protocol === "https:" || target.protocol === "http:"))) {
    throw new GuardError(400, "This URL is not allowed");
  }
  const addresses = await addressesOf(hostname);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new GuardError(400, "This URL is not allowed");
  }
  // security-allow server-fetch: this is safeFetch itself, after the host and address checks above
  return await fetch(target, { ...init, redirect: "manual" });
};
