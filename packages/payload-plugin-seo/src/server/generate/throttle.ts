import type { TypedUser } from "payload";
import { GENERATE_WINDOW_MS, MAX_GENERATIONS_PER_WINDOW } from "../../constants/generation";

const windows = new Map<string, { start: number; count: number }>();

export function takeGenerationSlot(user: TypedUser, now = Date.now()): boolean {
  const key = `${user.collection}:${user.id}`;
  const current = windows.get(key);

  if (!current || now - current.start >= GENERATE_WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    return true;
  }

  current.count += 1;

  return current.count <= MAX_GENERATIONS_PER_WINDOW;
}
