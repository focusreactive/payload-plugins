import { draftMode, headers } from "next/headers";
import type { Payload } from "payload";

export const previewUser = async (payload: Payload) => {
  const { isEnabled } = await draftMode();
  if (!isEnabled) {
    return null;
  }
  const { user } = await payload.auth({ headers: await headers() });
  return user;
};
