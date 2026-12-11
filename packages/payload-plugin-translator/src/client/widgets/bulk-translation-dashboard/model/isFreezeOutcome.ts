import type { FreezeOutcome } from "./FreezeRun.types.js";

const KINDS: Record<FreezeOutcome["kind"], true> = {
  withdrawn: true,
  "too-many": true,
  added: true,
  failed: true,
};

export function isFreezeOutcome(data: unknown): data is FreezeOutcome {
  return (
    typeof data === "object" &&
    data !== null &&
    "kind" in data &&
    Object.hasOwn(KINDS, String(data.kind))
  );
}
