import { GuardError } from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";

import type { Operation, SignedInRequest } from "../server/fieldEdit/draftField.js";
import type { VisualEditingGuard } from "../server/guarded.js";
import { storedDocumentOf } from "../server/storedDocument.js";
import { settled } from "./answer.js";
import {
  documentShape,
  localeShape,
  MAX_PATH,
  MAX_ROWS,
  MAX_ID,
  readDocument,
  signedIn,
  optionalTextOf,
  textOf,
} from "./document.js";
import { editUrlOf, previewUrlOf } from "./previewUrl.js";
import { VISUAL_EDITING_SKILL } from "./skill.js";

const MAX_VALUE_CHARS = 50_000;
const MAX_TOKEN_CHARS = 64_000;

const operationShape = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("move"),
    rowId: z.string().max(MAX_ID),
    by: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.object({ type: z.literal("duplicate"), rowId: z.string().max(MAX_ID) }),
  z.object({ type: z.literal("remove"), rowId: z.string().max(MAX_ID) }),
  z.object({
    type: z.literal("setVisibility"),
    rowId: z.string().max(MAX_ID),
    hidden: z.boolean(),
  }),
  z.object({
    type: z.literal("add"),
    beside: z.string().max(MAX_ID).nullable(),
    side: z.enum(["before", "after"]),
    blockType: z.string().max(MAX_ID).optional(),
  }),
  z.object({ type: z.literal("restore"), token: z.string().max(MAX_TOKEN_CHARS) }),
]);

const fieldsOf = (raw: unknown) =>
  (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

const readRows = (raw: unknown) => {
  const { path, key, base, operation } = fieldsOf(raw);
  const rowIds =
    Array.isArray(base) &&
    base.length <= MAX_ROWS &&
    base.every((id) => typeof id === "string" && id.length <= MAX_ID)
      ? (base as string[])
      : null;
  if (!rowIds) {
    throw new GuardError(
      400,
      `base must be the list of the field's current row ids, at most ${MAX_ROWS}`
    );
  }
  return {
    ...readDocument(raw),
    path: textOf(path, "path", MAX_PATH),
    key: optionalTextOf(key, "key", MAX_PATH),
    base: rowIds,
    operation,
  };
};

const valueOf = (value: unknown, name = "value") => {
  if (typeof value !== "string" || value.length > MAX_VALUE_CHARS) {
    throw new GuardError(400, `${name} must be a text of at most ${MAX_VALUE_CHARS} characters`);
  }
  return value;
};

const withoutUndefined = <T extends object>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));

export const registerPreviewTool = (guard: VisualEditingGuard, adminBasePath: string) => {
  guard.tool({
    name: "getPreviewUrl",
    capability: "preview",
    description:
      "Returns the admin link of a document and the link of its live preview, for a user signed in to the admin. Read the visual-editing skill first.",
    parameters: { ...documentShape, ...localeShape },
    input: readDocument,
    handler: async ({ input, req }) => {
      const user = signedIn(req).user;
      const stored = storedDocumentOf(req.payload, input);
      const readable =
        stored && (await stored.readAsTheEditor({ depth: 0, locale: input.locale, user }));
      if (!readable) {
        throw new GuardError(404, "Not found");
      }
      return {
        editUrl: editUrlOf(req, input, adminBasePath),
        previewUrl: await previewUrlOf(req, input, stored, user),
      };
    },
  });
};

type Operations = {
  fieldEdit: Operation<object>;
  rowOptions?: Operation<object>;
  rowOperation?: Operation<object>;
};

const run = async (operation: Operation<object>, req: SignedInRequest, body: object) =>
  settled(await operation.run(req, withoutUndefined(body)));

export const registerEditingTools = (guard: VisualEditingGuard, operations: Operations) => {
  guard.tool({
    name: "editField",
    capability: "editInline",
    description:
      "Changes one text, textarea or upload field of a document in its latest draft, the way editing on the page does. It never publishes. Read the visual-editing skill first.",
    parameters: {
      ...documentShape,
      ...localeShape,
      key: z.string().max(MAX_PATH),
      value: z.string().max(MAX_VALUE_CHARS),
      base: z.string().max(MAX_VALUE_CHARS).optional(),
    },
    input: (raw) => ({
      ...readDocument(raw),
      key: textOf(fieldsOf(raw).key, "key", MAX_PATH),
      value: valueOf(fieldsOf(raw).value),
      base: fieldsOf(raw).base === undefined ? undefined : valueOf(fieldsOf(raw).base, "base"),
    }),
    handler: async ({ input, req }) => await run(operations.fieldEdit, signedIn(req), input),
  });

  const { rowOptions, rowOperation } = operations;
  if (!(rowOptions && rowOperation)) return;

  guard.tool({
    name: "getRows",
    capability: "editInline",
    description:
      "Reads the rows of a blocks or array field: their ids, the blocks that can be added, and what may be done. Read the visual-editing skill first.",
    parameters: {
      ...documentShape,
      ...localeShape,
      path: z.string().max(MAX_PATH),
      key: z.string().max(MAX_PATH).optional(),
    },
    input: (raw) => ({
      ...readDocument(raw),
      path: textOf(fieldsOf(raw).path, "path", MAX_PATH),
      key: optionalTextOf(fieldsOf(raw).key, "key", MAX_PATH),
    }),
    handler: async ({ input, req }) => {
      const { options } = (await run(rowOptions, signedIn(req), input)) as {
        options: object | null;
      };
      if (!options) {
        throw new GuardError(404, "Not found");
      }
      return { options };
    },
  });

  guard.tool({
    name: "changeRows",
    capability: "editInline",
    description:
      "Moves, duplicates, removes, hides or adds a row of a blocks or array field in the latest draft, or restores a removed row. It never publishes. Read the visual-editing skill first.",
    parameters: {
      ...documentShape,
      ...localeShape,
      path: z.string().max(MAX_PATH),
      key: z.string().max(MAX_PATH).optional(),
      base: z.array(z.string().max(MAX_ID)).max(MAX_ROWS),
      operation: operationShape,
    },
    input: readRows,
    handler: async ({ input, req }) => {
      const answer = (await run(rowOperation, signedIn(req), input)) as {
        ok?: boolean;
        refusal?: string;
      };
      if (answer.ok === false) {
        throw new GuardError(409, `The rows were not changed: ${answer.refusal ?? "failed"}`);
      }
      return answer;
    },
  });
};

export const registerVisualEditingSkill = (guard: VisualEditingGuard) => {
  guard.skill(VISUAL_EDITING_SKILL);
};
