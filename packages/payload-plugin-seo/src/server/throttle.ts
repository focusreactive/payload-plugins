import type { TypedUser } from "payload";

export function createUserThrottle(windowMs: number, maxPerWindow: number) {
  const windows = new Map<string, { start: number; count: number }>();

  return function takeSlot(user: TypedUser, now = Date.now()): boolean {
    const key = `${user.collection}:${user.id}`;
    const current = windows.get(key);

    if (!current || now - current.start >= windowMs) {
      windows.set(key, { start: now, count: 1 });
      return true;
    }

    current.count += 1;

    return current.count <= maxPerWindow;
  };
}
