import { campaignQuery } from "./pageUrl";

export function getPagePath(pathname: string, search: string) {
  if (typeof window === "undefined") return "";

  return `${pathname}${campaignQuery(search)}`;
}
