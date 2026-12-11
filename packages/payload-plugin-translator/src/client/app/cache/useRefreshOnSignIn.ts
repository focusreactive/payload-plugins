"use client";

import { useAuth } from "@payloadcms/ui";
import type { QueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { userKey } from "../../../types/wire/userKey.js";
import { translationKeys } from "../../entities/translation/index.js";

const SIGNED_IN_WITHOUT_ID = "signed-in-without-id";

export function useRefreshOnSignIn(queryClient: QueryClient, rightsFor: string | null): void {
  const { user } = useAuth();
  const router = useRouter();
  const signedIn = user != null;
  const clientKey = signedIn ? (userKey(user) ?? SIGNED_IN_WITHOUT_ID) : null;
  const asked = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (clientKey === rightsFor) {
      asked.current = undefined;
      return;
    }
    if (asked.current !== clientKey) {
      asked.current = clientKey;
      router.refresh();
    }
  }, [clientKey, rightsFor, router]);

  useEffect(() => {
    if (!signedIn) void queryClient.resetQueries({ queryKey: translationKeys.documents });
  }, [signedIn, queryClient]);
}
