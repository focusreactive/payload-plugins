const CAMPAIGN_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "gclid",
  "gbraid",
  "wbraid",
  "dclid",
]);

/** Keeps only campaign parameters: the rest of a query string can carry search terms, tokens or e-mail addresses. */
export function campaignQuery(search: string): string {
  const kept = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(search)) {
    if (CAMPAIGN_PARAMS.has(key.toLowerCase())) kept.append(key, value);
  }
  const query = kept.toString();

  return query ? `?${query}` : "";
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** `page_location` and `page_referrer` for GA4, without the query strings and fragments it would collect by itself. */
export function pageUrlParams(): { page_location: string; page_referrer: string } {
  const location = parse(window.location.href);
  const referrer = parse(document.referrer);

  return {
    page_location: location
      ? `${location.origin}${location.pathname}${campaignQuery(location.search)}`
      : "",
    page_referrer: referrer ? `${referrer.origin}${referrer.pathname}` : "",
  };
}
