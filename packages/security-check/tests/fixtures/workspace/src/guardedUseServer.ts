"use server";

import { action } from "@focus-reactive/payload-plugin-guard";

export type Answer = { ok: boolean };

export const publish = action({} as never);
export const archive = action({} as never);
