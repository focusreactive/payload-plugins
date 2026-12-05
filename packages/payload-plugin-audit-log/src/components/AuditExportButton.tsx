"use client";

import { Button, useConfig, useListQuery } from "@payloadcms/ui";
import { useEffect, useState } from "react";
import { GUARD_NAME } from "../constants";
import { toBracketParams } from "../utils/toBracketParams";

type ExportFormat = "csv" | "ndjson";

function useCanExport(apiRoute: string): boolean {
  const [canExport, setCanExport] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const readCapabilities = async () => {
      try {
        const response = await fetch(`${apiRoute}/${GUARD_NAME}/capabilities`, {
          credentials: "include",
          signal: controller.signal,
        });
        const held = (response.ok ? await response.json() : {}) as { export?: boolean };
        setCanExport(held.export === true);
      } catch {
        setCanExport(false);
      }
    };
    readCapabilities();
    return () => controller.abort();
  }, [apiRoute]);
  return canExport;
}

export function AuditExportButton() {
  const { config } = useConfig();
  const { query } = useListQuery();
  const canExport = useCanExport(config.routes.api);
  if (!canExport) return null;

  const exportUrl = (format: ExportFormat) => {
    const params = toBracketParams(query?.where);
    if (query?.search) params.set("search", query.search);
    params.set("format", format);
    return `${config.routes.api}/${GUARD_NAME}/export?${params.toString()}`;
  };

  return (
    <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
      <Button buttonStyle="secondary" el="anchor" size="small" url={exportUrl("csv")}>
        Export CSV
      </Button>
      <Button buttonStyle="secondary" el="anchor" size="small" url={exportUrl("ndjson")}>
        Export NDJSON
      </Button>
    </div>
  );
}
