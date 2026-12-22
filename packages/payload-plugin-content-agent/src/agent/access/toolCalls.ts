import { isDocId, isRecord } from "../../borders.js";
import type { AccessTarget } from "./entities.js";
import type { UserAccess } from "./userAccess.js";

const UPDATE_TOOLS = new Set([
  "updateDocument",
  "editContent",
  "translateContent",
  "findReplaceContent",
  "copyBlock",
]);
const CREATE_TOOLS = new Set(["createDocument", "cloneDocument", "importArticle"]);

const textOf = (value: unknown): string | undefined =>
  typeof value === "string" && value ? value : undefined;

/**
 * The refusal of a call of a write tool that the role of the person excludes. It comes before the
 * question to the person and before a model works on the change.
 */
export async function callRefusal(
  access: UserAccess,
  toolName: string,
  input: unknown
): Promise<string | null> {
  const creates = CREATE_TOOLS.has(toolName);

  if ((!creates && !UPDATE_TOOLS.has(toolName)) || !isRecord(input) || input.preview === true)
    return null;
  const global = textOf(input.global);
  const collection = textOf(input.toCollection) ?? textOf(input.collection);
  const target: AccessTarget | null = global ? { global } : collection ? { collection } : null;

  // A target outside the schema gets the error of the tool, which lists the valid ones.
  if (!target || !access.allows("read", target)) return null;
  if (creates) return access.allows("create", target) ? null : access.refusal("create", target);
  if (!access.allows("update", target)) return access.refusal("update", target);
  const id = input.toId ?? input.id;

  return isDocId(id) || global
    ? access.writeRefusal("update", target, { id: isDocId(id) ? id : undefined })
    : null;
}

type Executable = { execute?: (...args: never[]) => unknown };

/** The write tools with the refusal of `callRefusal` before each call. */
export function refuseClosedWrites<Tools extends Record<string, unknown>>(
  tools: Tools,
  access: UserAccess
): Tools {
  const out: Record<string, unknown> = { ...tools };

  for (const [name, tool] of Object.entries(tools)) {
    const execute = isRecord(tool) ? (tool as Executable).execute : undefined;

    if ((!UPDATE_TOOLS.has(name) && !CREATE_TOOLS.has(name)) || typeof execute !== "function")
      continue;
    out[name] = {
      ...(tool as object),
      execute: async (...args: never[]) => {
        const refused = await callRefusal(access, name, args[0]);

        return refused ? { error: refused } : execute(...args);
      },
    };
  }

  return out as Tools;
}
