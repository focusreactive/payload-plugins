"use client";

import { useAuth, useConfig } from "@payloadcms/ui";
import { useEffect, useState } from "react";

import { GUARD_NAME } from "../../constants";
import type { AbCapability } from "../../types/config";

export type AbCapabilities = Record<AbCapability, boolean>;

const NONE: AbCapabilities = { createVariant: false, splitTraffic: false };

export function useAbCapabilities(): AbCapabilities | null {
  const { config } = useConfig();
  const { user } = useAuth();
  const [held, setHeld] = useState<AbCapabilities | null>(null);
  const url = `${config.serverURL}${config.routes.api}/${GUARD_NAME}/capabilities`;

  useEffect(() => {
    const controller = new AbortController();
    const readCapabilities = async () => {
      try {
        const response = await fetch(url, { credentials: "include", signal: controller.signal });
        const body = (response.ok ? await response.json() : {}) as Partial<AbCapabilities>;
        setHeld({
          createVariant: body.createVariant === true,
          splitTraffic: body.splitTraffic === true,
        });
      } catch {
        if (!controller.signal.aborted) setHeld(NONE);
      }
    };
    readCapabilities();
    return () => controller.abort();
  }, [url, user?.id]);

  return held;
}
