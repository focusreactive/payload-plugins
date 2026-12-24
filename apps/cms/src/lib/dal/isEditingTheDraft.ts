import { draftMode, headers } from "next/headers";
import { cache } from "react";

import { getPayloadClient } from "@/dal/payload-client";

export const isEditingTheDraft = cache(async (): Promise<boolean> => {
  const { isEnabled: isDraftMode } = await draftMode();
  if (!isDraftMode) return false;

  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: await headers() });
  return Boolean(user);
});
