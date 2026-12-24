import { GuardError } from "@focus-reactive/payload-plugin-guard";
import { createBoundedCache } from "./cache/boundedCache";

export const THROTTLE_WINDOW_MS = 60_000;
export const THROTTLE_MAX_REQUESTS = 120;

const windows = createBoundedCache<{ count: number }>({
  ttlMs: THROTTLE_WINDOW_MS,
  maxEntries: 10_000,
});

export function throttle(userKey: string): void {
  const window = windows.get(userKey) ?? windows.set(userKey, { count: 0 });
  window.count += 1;
  if (window.count > THROTTLE_MAX_REQUESTS) {
    throw new GuardError(429, "Too many analytics requests; try again in a minute");
  }
}

export function __clearThrottleForTests(): void {
  windows.clear();
}
