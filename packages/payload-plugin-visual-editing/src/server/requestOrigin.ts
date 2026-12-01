import type { PayloadRequest } from "payload";

const SAME_ORIGIN = "same-origin";

const FORWARDED_PROTOCOL = "X-Forwarded-Proto";

const SECURE_PROTOCOL = "https:";

const originOf = (url: string | null | undefined): string | null => {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
};

const protocolOf = ({ headers, protocol }: PayloadRequest): string => {
  const [forwarded] = (headers.get(FORWARDED_PROTOCOL) ?? "").split(",");
  const named = forwarded?.trim() || protocol || SECURE_PROTOCOL;
  return named.endsWith(":") ? named : `${named}:`;
};

const originOfTheServer = (req: PayloadRequest): string | null => {
  const configured = originOf(req.payload.config.serverURL);
  if (configured) return configured;
  const host = req.headers.get("Host");
  return host ? originOf(`${protocolOf(req)}//${host}`) : null;
};

export const isFromTheOriginOfTheServer = (req: PayloadRequest): boolean => {
  const fetchSite = req.headers.get("Sec-Fetch-Site");
  if (fetchSite !== null) return fetchSite === SAME_ORIGIN;
  const askedFrom = originOf(req.headers.get("Origin"));
  return askedFrom !== null && askedFrom === originOfTheServer(req);
};
