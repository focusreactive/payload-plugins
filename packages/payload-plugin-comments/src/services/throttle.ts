import {
  COMMENT_WINDOW_MS,
  MAX_COMMENTS_PER_WINDOW,
  MAX_MENTION_EMAILS_PER_WINDOW,
  MAX_TRACKED_USERS,
  MENTION_EMAIL_WINDOW_MS,
} from "../constants";

interface Window {
  start: number;
  used: number;
}

export interface Throttle {
  take(key: string, wanted?: number, now?: number): number;
}

export const createThrottle = (windowMs: number, max: number): Throttle => {
  const windows = new Map<string, Window>();

  const evictExpired = (now: number) => {
    for (const [key, { start }] of windows) {
      if (now - start >= windowMs) {
        windows.delete(key);
      }
    }
  };

  return {
    take(key, wanted = 1, now = Date.now()) {
      let current = windows.get(key);
      if (!current || now - current.start >= windowMs) {
        if (windows.size >= MAX_TRACKED_USERS) {
          evictExpired(now);
        }
        current = { start: now, used: 0 };
        windows.set(key, current);
      }
      const granted = Math.max(0, Math.min(wanted, max - current.used));
      current.used += granted;
      return granted;
    },
  };
};

export const commentThrottle = createThrottle(COMMENT_WINDOW_MS, MAX_COMMENTS_PER_WINDOW);
export const mentionEmailThrottle = createThrottle(
  MENTION_EMAIL_WINDOW_MS,
  MAX_MENTION_EMAILS_PER_WINDOW
);
