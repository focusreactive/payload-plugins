import { useConfig } from "@payloadcms/ui";

import { createRequest, type ApiRequest } from "../../../api/createRequest";

/** Payload's own REST, relative for the same reason as `useApiBase`. */
export function usePayloadRequest(): ApiRequest {
  const { config } = useConfig();
  const baseURL = config.routes.api;
  return createRequest({ baseURL });
}
