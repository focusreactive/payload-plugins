import { newRowOf } from "@focus-reactive/payload-plugin-visual-editing";
import type { NewRow } from "@focus-reactive/payload-plugin-visual-editing";
import { draftMode, headers } from "next/headers";

import { getPayloadClient } from "@/dal/payload-client";

export async function getNewRow(row: unknown): Promise<NewRow | null> {
  const { isEnabled: isDraftMode } = await draftMode();
  if (!isDraftMode) {
    return null;
  }

  return newRowOf({ headers: await headers(), payload: await getPayloadClient(), row });
}
