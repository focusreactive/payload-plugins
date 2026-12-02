import { GuardError } from "@focus-reactive/payload-plugin-guard";
import type { z } from "zod";

export function parseInput<T extends z.ZodType>(schema: T, raw: unknown): z.infer<T> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new GuardError(400, "Invalid input");
  return parsed.data;
}
