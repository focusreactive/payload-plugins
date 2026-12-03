import { draftMode, headers } from "next/headers";
import { cache } from "react";

import type { User } from "@/payload-types";

import { getPayloadClient } from "./payload-client";

export interface SiteReader {
  draft: boolean;
  user: User | null;
}

const VISITOR: SiteReader = { draft: false, user: null };

/** The signed-in user while draft mode is on, otherwise an anonymous visitor; pass both with `overrideAccess: false`. */ export const getSiteReader =
  cache(async (): Promise<SiteReader> => {
    const { isEnabled } = await draftMode();
    if (!isEnabled) return VISITOR;

    const payload = await getPayloadClient();
    const { user } = await payload.auth({ headers: await headers() });
    return user?.collection === "users" ? { draft: true, user } : VISITOR;
  });
