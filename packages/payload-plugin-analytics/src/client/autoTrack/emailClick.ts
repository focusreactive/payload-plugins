import { FR_LEAD_TYPE_PARAM, LEAD_ACTION_EVENT_NAME } from "../../constants/events";
import type { LeadActionInstaller } from "./types";
import { shouldSkip } from "./shouldSkip";
import { getPagePath } from "../../utils/page/getPagePath";

export const installEmailClick: LeadActionInstaller = (provider) => {
  const handler = (e: Event) => {
    const target = e.target as Element | null;
    const anchor = target?.closest('a[href^="mailto:"]') as HTMLAnchorElement | null;

    if (!anchor) return;
    if (shouldSkip(anchor)) return;

    provider.trackEvent(LEAD_ACTION_EVENT_NAME, {
      [FR_LEAD_TYPE_PARAM]: "email_click",
      link_url: anchor.href,
      page_path: getPagePath(window.location.pathname, window.location.search),
      page_title: document.title,
    });
  };

  document.addEventListener("click", handler, { capture: true });

  return () => document.removeEventListener("click", handler, { capture: true });
};
