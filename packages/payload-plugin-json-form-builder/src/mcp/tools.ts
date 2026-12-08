import type { Guard } from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";
import type { JsonFormCapability, JsonFormPluginConfig } from "../plugin.js";
import { JSON_FORM_SKILL } from "./skill.js";
import { MAX_FORM_NODES, parseFormInput, validateForm } from "./form.js";

const MAX_TOP_LEVEL_NODES = 200;

export const registerJsonFormTools = (
  guard: Guard<JsonFormCapability>,
  options: JsonFormPluginConfig
) => {
  guard.tool({
    name: "validateForm",
    capability: "build",
    description: `Checks a form definition (a list of typed nodes, at most ${MAX_FORM_NODES} in all) the way the admin builder does, before it is saved. Read the json-form-builder skill first.`,
    parameters: {
      form: z.array(z.record(z.string(), z.unknown())).min(1).max(MAX_TOP_LEVEL_NODES),
    },
    input: parseFormInput,
    handler: async ({ input }) => validateForm(input),
  });

  guard.tool({
    name: "listShapes",
    capability: "build",
    description:
      "Lists the named field sets this CMS offers: a node with one of these names in `shape` takes the set's fields. Read the json-form-builder skill first.",
    parameters: {},
    input: () => ({}),
    handler: async () => ({ shapes: options.shapes ?? {} }),
  });

  guard.skill(JSON_FORM_SKILL);
};
