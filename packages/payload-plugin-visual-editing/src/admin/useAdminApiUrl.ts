import { useConfig } from "@payloadcms/ui";
import { formatAdminURL } from "payload/shared";

export function useAdminApiUrl(): string {
  const { config } = useConfig();
  return formatAdminURL({ apiRoute: config.routes.api, path: "" });
}
