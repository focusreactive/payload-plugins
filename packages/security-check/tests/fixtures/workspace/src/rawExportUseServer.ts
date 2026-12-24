"use server";

import { action } from "@focus-reactive/payload-plugin-guard";

export const publish = action({} as never);
export async function raw() {
  return 1;
}
