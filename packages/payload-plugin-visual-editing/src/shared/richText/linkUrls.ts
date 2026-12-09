const ALLOWED_SCHEMES: ReadonlySet<string> = new Set(["http:", "https:", "mailto:", "tel:"]);

const SCHEME = /^[a-z][a-z\d+.-]*:/iu;

const HOST_AND_PORT = /^(?:localhost|[a-z\d-]+(?:\.[a-z\d-]+)+):\d{1,5}(?:[/?#]|$)/iu;

const LAST_CHARACTER_BROWSERS_IGNORE = " ";

const withoutIgnoredCharacters = (url: string): string =>
  [...url].filter((character) => character > LAST_CHARACTER_BROWSERS_IGNORE).join("");

export const linkUrlOf = (typed: string): string => typed.trim();

export const isAllowedLinkUrl = (url: string): boolean => {
  const compact = withoutIgnoredCharacters(url);
  if (compact === "") return false;
  const scheme = SCHEME.exec(compact)?.[0]?.toLowerCase();
  if (scheme === undefined || ALLOWED_SCHEMES.has(scheme)) return true;
  return HOST_AND_PORT.test(compact);
};
