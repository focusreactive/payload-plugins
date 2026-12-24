const PROBE_WITH_EVERY_CHARACTER_KIND = "Aa0-._~%20";
const PURE_PARAMETER = /^(?::\w+|)(?:\((.*)\))?[*+?]?$/u;

function acceptsAnySegment(pattern: string | undefined): boolean {
  if (pattern === undefined) return true;
  try {
    return new RegExp(`^(?:${pattern})$`, "i").test(PROBE_WITH_EVERY_CHARACTER_KIND);
  } catch {
    return false;
  }
}

function isOpenSegment(segment: string): boolean {
  if (!/[:()*+?]/u.test(segment)) return true;
  const pure = PURE_PARAMETER.exec(segment);
  if (!pure) return false;
  return acceptsAnySegment(pure[1]);
}

export const hasOnlyOpenSegments = (path: string): boolean => {
  return path.split("/").filter(Boolean).every(isOpenSegment);
};
