import { type Gate, type Guard, GuardError } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, PayloadRequest } from "payload";

export type TranslatorCapability = "translate" | "translateInBulk" | "publish" | "manageJobs";

export const TRANSLATOR_CAPABILITIES = [
  "translate",
  "translateInBulk",
  "publish",
  "manageJobs",
] as const satisfies readonly TranslatorCapability[];

export type TranslatorAccess = Record<TranslatorCapability, Gate>;

export type TranslatorGuard = Guard<TranslatorCapability>;

export const holds = async (gate: Gate, req: PayloadRequest): Promise<boolean> =>
  (await gate({ req })) === true;

export async function demand(gate: Gate, req: PayloadRequest): Promise<void> {
  if (!(await holds(gate, req))) throw new GuardError(403, "Forbidden");
}

export const collectionOf = (guard: TranslatorGuard, input: unknown): CollectionSlug =>
  guard.slug(input) as CollectionSlug;
