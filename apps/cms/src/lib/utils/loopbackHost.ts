const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

export const loopbackHostOf = (hostname: string, reason: string) =>
  LOOPBACK_HOSTS.has(hostname) ? { privateHosts: { hosts: [hostname], reason } } : {};
