import { headers } from "next/headers";

const MAX_QUERY_LENGTH = 200;
const WINDOW_MS = 60_000;
const MAX_SEARCHES_PER_WINDOW = 20;
const MAX_TRACKED_CLIENTS = 10_000;

const windows = new Map<string, { count: number; resetAt: number }>();

export const capSearchQuery = (raw: string | undefined): string | undefined =>
  raw?.trim().slice(0, MAX_QUERY_LENGTH) || undefined;

/** Each search spends a paid embedding call, so one client gets a few per minute on each server instance. */
export async function isSearchRateLimited(): Promise<boolean> {
  const client = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const current = windows.get(client);

  if (!current || current.resetAt <= now) {
    if (windows.size >= MAX_TRACKED_CLIENTS) {
      for (const [key, window] of windows) {
        if (window.resetAt <= now) windows.delete(key);
      }
      const [oldest] = windows.keys();
      if (windows.size >= MAX_TRACKED_CLIENTS && oldest) windows.delete(oldest);
    }
    windows.set(client, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }

  current.count += 1;
  return current.count > MAX_SEARCHES_PER_WINDOW;
}
