"use client";

import { useAuth } from "@payloadcms/ui";
import type { QueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { translationKeys } from "../../entities/translation/index.js";

export function useRefreshOnSignIn(queryClient: QueryClient): void {
  const { user } = useAuth();
  const router = useRouter();
  const signedIn = user != null;
  const wasSignedOut = useRef(!signedIn);

  useEffect(() => {
    if (signedIn && wasSignedOut.current) router.refresh();
    if (!signedIn) void queryClient.resetQueries({ queryKey: translationKeys.documents });
    wasSignedOut.current = !signedIn;
  }, [signedIn, router, queryClient]);
}
