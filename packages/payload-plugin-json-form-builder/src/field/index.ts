import type { FieldHook, JSONField, PayloadRequest } from "payload";
import { CONFIG_KEY } from "../config.js";
import type { JsonFormServer } from "../config.js";
import { jsonErrors } from "./checks.js";
import { deepMerge } from "./deepMerge.js";

export const MARKER = "jsonFormBuilder";

export type JsonFieldOptions = {
  shares?: boolean;
};

export type Mark = { library?: boolean; shares?: boolean; rows?: boolean };

export const serverOf = (req: PayloadRequest): JsonFormServer => {
  const server = req.payload.config.custom?.[CONFIG_KEY] as JsonFormServer | undefined;
  if (!server) {
    throw new Error("[json-form-builder] jsonField needs jsonFormPlugin in the plugins array");
  }
  return server;
};

const beforeValidate: FieldHook = (args) => serverOf(args.req).beforeValidate(args);
const beforeChange: FieldHook = (args) => serverOf(args.req).beforeChange(args);
const afterRead: FieldHook = (args) => serverOf(args.req).afterRead(args);

// The change check runs on the value project hooks leave, and they read what the reader may see.
const aroundProjectHooks = (hooks: JSONField["hooks"]): JSONField["hooks"] => ({
  ...hooks,
  beforeValidate: [beforeValidate, ...(hooks?.beforeValidate ?? [])],
  beforeChange: [...(hooks?.beforeChange ?? []), beforeChange],
  afterRead: [afterRead, ...(hooks?.afterRead ?? [])],
});

export const jsonField = ({
  shares,
  hooks,
  ...overrides
}: JsonFieldOptions & Partial<JSONField> = {}): JSONField => ({
  ...deepMerge<JSONField>(
    {
      name: "settings",
      type: "json",
      // Replaces Payload's own, so `jsonError` - its report for json that does not parse - is kept.
      validate: (value, { jsonError, required }) => jsonError || jsonErrors(value, required),
      admin: { editorOptions: { insertSpaces: true, tabSize: 3 }, maxHeight: 600 },
      custom: { [MARKER]: { shares } },
    },
    overrides
  ),
  hooks: aroundProjectHooks(hooks),
});
