import { MAX_IP_LENGTH, MAX_USER_AGENT_LENGTH } from "../constants";

export type ClientInfo = { ip: string | null; userAgent: string | null };

const capped = (value: string | null | undefined, maxLength: number): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
};

const headerOf = (headers: Headers | undefined, name: string): string | null =>
  typeof headers?.get === "function" ? headers.get(name) : null;

export type ClientIpSource = { header?: string; trustedProxies?: number };

const DEFAULT_IP_HEADER = "x-forwarded-for";

const addressOf = (entries: string[], trustedProxies: number | undefined): string | undefined =>
  trustedProxies === undefined ? entries[0] : entries[Math.max(0, entries.length - trustedProxies)];

const clientIpOf = (
  headers: Headers | undefined,
  { header, trustedProxies }: ClientIpSource
): string | null => {
  const entries = (headerOf(headers, header ?? DEFAULT_IP_HEADER) ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const address = capped(addressOf(entries, trustedProxies), MAX_IP_LENGTH);
  return address ?? (header ? null : capped(headerOf(headers, "x-real-ip"), MAX_IP_LENGTH));
};

export const clientInfoOf = (
  headers: Headers | undefined,
  source: ClientIpSource = {}
): ClientInfo => ({
  ip: clientIpOf(headers, source),
  userAgent: capped(headerOf(headers, "user-agent"), MAX_USER_AGENT_LENGTH),
});
