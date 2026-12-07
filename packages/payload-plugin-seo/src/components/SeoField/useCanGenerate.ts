"use client";

import { useConfig } from "@payloadcms/ui";
import { useEffect, useState } from "react";
import { CAPABILITIES_ENDPOINT_PATH } from "../../constants/guard";

async function holdsGenerate(apiRoute: string): Promise<boolean> {
  try {
    const res = await fetch(`${apiRoute}${CAPABILITIES_ENDPOINT_PATH}`, { credentials: "include" });

    return res.ok && ((await res.json()) as { generate?: unknown }).generate === true;
  } catch {
    return false;
  }
}

export function useCanGenerate(configured: boolean): boolean {
  const { config } = useConfig();
  const apiRoute = config.routes.api;
  const [canGenerate, setCanGenerate] = useState(false);

  useEffect(() => {
    if (!configured) return;

    let alive = true;
    const lookUp = async () => {
      const held = await holdsGenerate(apiRoute);
      if (alive) setCanGenerate(held);
    };
    lookUp();

    return () => {
      alive = false;
    };
  }, [configured, apiRoute]);

  return configured && canGenerate;
}
