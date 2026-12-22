import type { DocTarget } from "../documentIo.js";
import type { WriteCheck } from "../../access/writeCheck.js";
import type { IoContext } from "./context.js";

/**
 * Payload applies the access rules to a write of the Local API itself, but it drops a field that
 * the person may not set and says nothing. The check before it names the field.
 */
export const localRefusal = async (
  { access }: IoContext,
  operation: "create" | "update",
  target: DocTarget,
  write: WriteCheck
): Promise<string | null> =>
  access
    ? access.writeRefusal(operation, target, { ...write, data: structuredClone(write.data) })
    : null;
