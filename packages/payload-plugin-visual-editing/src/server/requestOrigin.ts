import type { PayloadRequest } from "payload";

const SAME_ORIGIN = "same-origin";

const hostOf = (url: string | null | undefined): string | null => {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
};

const hostsOfTheServer = ({ headers, payload }: PayloadRequest): (string | null)[] => {
  const configured = hostOf(payload.config.serverURL);
  return configured ? [configured] : [headers.get("Host")];
};

export const isFromTheOriginOfTheServer = (req: PayloadRequest): boolean => {
  const fetchSite = req.headers.get("Sec-Fetch-Site");
  if (fetchSite !== null) return fetchSite === SAME_ORIGIN;
  const askedFrom = hostOf(req.headers.get("Origin"));
  return askedFrom !== null && hostsOfTheServer(req).includes(askedFrom);
};
