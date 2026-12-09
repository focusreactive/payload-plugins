import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";
import type { GuardedPluginOptions } from "@focus-reactive/payload-plugin-guard";
import type { Config, Field, GlobalConfig, JSONField, Plugin, RichTextField } from "payload";
import { anchorField } from "./field/anchorField.js";
import { jsonLibraryField } from "./library/jsonLibraryField.js";
import type { JsonLibraryOptions } from "./library/jsonLibraryField.js";
import { MARKER } from "./field/index.js";
import type { Mark } from "./field/index.js";
import type { Holds } from "./field/htmlToLexical.js";
import { jsonFormServer } from "./field/server.js";
import { CONFIG_KEY } from "./config.js";
import type { JsonFormClientConfig } from "./config.js";
import type { TypedNode } from "./field/typedJson.js";
import { registerJsonFormTools } from "./mcp/tools.js";

const FIELD = "@focus-reactive/payload-plugin-json-form-builder/rsc#JsonFormField";
const ANCHOR_NAME = "jsonFormAnchor";
const GLOBAL_SLUG = "json-form";

export type JsonFormCapability = "build";

export type JsonFormGlobalConfig = {
  slug?: string;
  label?: GlobalConfig["label"];
  admin?: GlobalConfig["admin"];
  hooks?: GlobalConfig["hooks"];
  fields?: Field[];
};

export type JsonFormPluginConfig = {
  global?: false | JsonFormGlobalConfig;
  library?: boolean | JsonLibraryOptions;
  richText?:
    | false
    | {
        editor: RichTextField["editor"];
        holds?: Holds;
      };
  uploads?: false | string;
  shapes?: Record<string, TypedNode[]>;
};

const walk = (
  fields: Field[] | undefined,
  visit: (field: Field, inRow: boolean) => void,
  inRow = false
) => {
  for (const field of fields ?? []) {
    visit(field, inRow);
    if ("fields" in field && Array.isArray(field.fields))
      walk(field.fields, visit, inRow || field.type === "array");
    if ("tabs" in field && Array.isArray(field.tabs))
      for (const tab of field.tabs) walk(tab.fields, visit, inRow);
    if ("blocks" in field && Array.isArray(field.blocks)) {
      for (const block of field.blocks) if (typeof block === "object") walk(block.fields, visit);
    }
  }
};

const marked = (field: Field) =>
  field.type === "json" ? ((field.custom?.[MARKER] ?? null) as Mark | null) : null;

const freeName = (fields: Field[]) => {
  const taken = new Set(fields.map((field) => ("name" in field ? field.name : "")));
  let name = ANCHOR_NAME;
  for (let n = 2; taken.has(name); n++) name = `${ANCHOR_NAME}${n}`;
  return name;
};

const ownGlobal = (options: JsonFormPluginConfig) =>
  options.global === false ? [] : [options.global?.slug ?? GLOBAL_SLUG];

export const jsonFormPlugin: (
  options: GuardedPluginOptions<JsonFormPluginConfig, JsonFormCapability>
) => Plugin = createGuardedPlugin<JsonFormPluginConfig, JsonFormCapability>({
  name: "json-form-builder",
  capabilities: ["build"],
  owns: (options) => ({ globals: ownGlobal(options) }),
  setup: ({ config: incoming, options, guard }) => {
    if ("build" in options) {
      throw new TypeError(
        '[json-form-builder] the build option is replaced by the build capability: pass access: accessPolicy.plugins["json-form-builder"]'
      );
    }
    const {
      global = {},
      library: wanted = false,
      richText = false,
      shapes = {},
      uploads = "media",
    } = options;
    const config: Config = { ...incoming };
    registerJsonFormTools(guard, options);

    let library: JsonFormClientConfig["library"] = null;

    const attach = (fields: Field[], global = "") => {
      walk(fields, (field, inRow) => {
        const own = marked(field);
        if (!own) return;
        if (own.library && "name" in field) {
          if (library) {
            console.warn(
              `[json-form-builder] the library field is mounted more than once; keeping global.${library.global}.${library.field}`
            );
          } else if (global) {
            library = { global, field: field.name };
          } else {
            console.warn(
              "[json-form-builder] the library field belongs in a global; this one is ignored"
            );
          }
        }
        const json = field as JSONField;
        const rows = inRow && !own.library;
        json.custom = { ...json.custom, [MARKER]: { ...own, rows } };
        json.admin = {
          ...json.admin,
          components: {
            ...json.admin?.components,
            Field: {
              path: FIELD,
              serverProps: {
                library: Boolean(own.library),
                shares: Boolean(own.shares),
                rows,
              },
            },
          },
        };
      });
    };

    config.collections = incoming.collections?.map((collection) => {
      attach(collection.fields);
      return collection;
    });
    config.globals = incoming.globals?.map((entry) => {
      attach(entry.fields, entry.slug);
      return entry;
    });

    let anchor = "";
    if (global !== false) {
      const {
        slug = GLOBAL_SLUG,
        label = "JSON form",
        fields: declared = [],
        admin,
        ...rest
      } = global;
      const fields = wanted
        ? [...declared, jsonLibraryField(wanted === true ? {} : wanted)]
        : declared;
      attach(fields, slug);
      const name = richText ? freeName(fields) : "";
      const mine = guard.global({
        ...rest,
        slug,
        label,
        admin: { hidden: fields.length === 0, ...admin },
        fields: richText && name ? [...fields, anchorField(name, richText.editor)] : fields,
      });
      config.globals = [...(config.globals ?? []), mine];
      // Payload reads a schema path as exactly three parts: `[entityType, entitySlug, ...field]`.
      if (name) anchor = `global.${slug}.${name}`;
    }

    const client: JsonFormClientConfig = {
      anchor,
      holds: richText ? (richText.holds ?? {}) : {},
      library,
      shapes,
      uploads,
    };
    config.admin = { ...config.admin, custom: { ...config.admin?.custom, [CONFIG_KEY]: client } };
    config.custom = {
      ...config.custom,
      [CONFIG_KEY]: jsonFormServer(guard, options.access.build),
    };

    return config;
  },
});
