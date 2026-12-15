import type { Payload } from "payload";

import type { RequestScope } from "../../shared/payload/RequestScope.shapes";
import { swallowOrThrow } from "../../shared/payload/swallowOrThrow";

export const now = (): string => {
  return new Date().toISOString();
};

export function writeOrLog(
  payload: Payload,
  scope: RequestScope,
  write: () => Promise<void>
): Promise<void> {
  return swallowOrThrow(scope, write, (err) =>
    payload.logger?.error?.({ err, msg: "[translator] the run record was not updated" })
  );
}
