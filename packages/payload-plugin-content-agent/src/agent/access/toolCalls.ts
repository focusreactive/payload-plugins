import { isDocId, isRecord } from "../../borders.js";
import type { AccessTarget } from "./entities.js";
import { leftOutNote, targetsOf } from "./texts.js";
import type { UserAccess } from "./userAccess.js";
import { duringWriteCall, newWriteCall } from "./writeCall.js";
import type { WriteCall } from "./writeCall.js";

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

const recordOf = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

const operationOf = (toolName: string): "create" | "update" | null =>
  CREATE_TOOLS.has(toolName) ? "create" : UPDATE_TOOLS.has(toolName) ? "update" : null;

function targetOf(input: Record<string, unknown>): AccessTarget | null {
  const global = textOf(input.global);
  const collection = textOf(input.toCollection) ?? textOf(input.collection);

  return global ? { global } : collection ? { collection } : null;
}

/** The fields that the model wrote itself in a call. */
const modelDataOf = (input: unknown): Record<string, unknown> => {
  const { data, add, remove } = recordOf(input);

  return { ...recordOf(add), ...recordOf(remove), ...recordOf(data) };
};

/**
 * The refusal of a call of a write tool that the rules of the site exclude. It comes before the
 * question to the person and before a model works on the change.
 */
export async function callRefusal(
  access: UserAccess,
  toolName: string,
  input: unknown
): Promise<string | null> {
  const operation = operationOf(toolName);

  if (!operation || !isRecord(input) || input.preview === true) return null;
  const target = targetOf(input);

  // A target outside the schema gets the error of the tool, which lists the valid ones.
  if (!target || !access.allows("read", target)) return null;
  if (!access.allows(operation, target)) return access.refusal(operation, target);
  const givenId = input.toId ?? input.id;
  const id = isDocId(givenId) ? givenId : undefined;

  if (operation === "create" || (id === undefined && !target.global)) return null;
  const locale = textOf(input.writeLocale) ?? textOf(input.locale);
  const refused = await access.writeRefusal("update", target, { id, locale });

  if (refused || toolName !== "updateDocument" || !isRecord(input.data)) return refused;
  const fitted = await duringWriteCall(newWriteCall(input.data), () =>
    access.fitWrite("update", target, { id, locale, data: recordOf(input.data) })
  );

  return "refused" in fitted ? fitted.refused : null;
}

interface WriteTool {
  execute?: (...args: never[]) => unknown;
  toModelOutput?: (args: { output: unknown }) => unknown;
}

const NOTE = "accessNote";

const withNote = (output: unknown, { leftOut }: WriteCall): unknown =>
  leftOut.size && isRecord(output) && !("error" in output)
    ? { ...output, [NOTE]: leftOutNote([...leftOut]) }
    : output;

/** A tool that writes its answer for the model itself does not know the note. */
function showsNote(toModelOutput: NonNullable<WriteTool["toModelOutput"]>) {
  return async (args: { output: unknown }) => {
    const shown = await toModelOutput(args);
    const note = isRecord(args.output) ? args.output[NOTE] : undefined;

    return typeof note === "string" && isRecord(shown) && typeof shown.value === "string"
      ? { ...shown, value: `${shown.value}\n${note}` }
      : shown;
  };
}

function guarded(name: string, tool: object, access: UserAccess): object {
  const { execute, toModelOutput } = tool as WriteTool;

  if (typeof execute !== "function") return tool;

  return {
    ...tool,
    execute: async (...args: never[]) => {
      const refused = await callRefusal(access, name, args[0]);

      if (refused) return { error: refused };
      const call = newWriteCall(modelDataOf(args[0]));

      return withNote(await duringWriteCall(call, async () => execute(...args)), call);
    },
    ...(toModelOutput ? { toModelOutput: showsNote(toModelOutput) } : {}),
  };
}

/**
 * The write tools of the agent for this person: each call that the rules exclude is refused before
 * it runs, and the answer names what the rules took out of a write. A person who may write nothing
 * gets no write tool.
 */
export function guardWriteTools<Tools extends Record<string, unknown>>(
  tools: Tools,
  access: UserAccess
): Tools {
  const targets = targetsOf(access.schema);
  const updates = targets.some((target) => access.allows("update", target));
  const creates = targets.some((target) => access.allows("create", target));

  return Object.fromEntries(
    Object.entries(tools).flatMap(([name, tool]) => {
      const isUpdate = UPDATE_TOOLS.has(name);

      if (!isUpdate && !CREATE_TOOLS.has(name)) return [[name, tool]];
      if (!(isUpdate ? updates : creates)) return [];

      return [[name, isRecord(tool) ? guarded(name, tool, access) : tool]];
    })
  ) as Tools;
}
