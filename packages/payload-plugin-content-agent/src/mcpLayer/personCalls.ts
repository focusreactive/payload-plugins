import type { CollectionConfig, Config, Plugin } from "payload";
import { isRecord } from "../borders.js";
import { requestOrigin } from "../requestOrigin.js";
import { settingsOfPerson } from "./chatPerson.js";
import type { McpHostOptions } from "./host.js";

const MCP_PLUGIN = "@payloadcms/plugin-mcp";
const MARK = "contentAgentPersonCalls";

const marked = (collection: CollectionConfig): CollectionConfig => ({
  ...collection,
  custom: { ...collection.custom, [MARK]: true },
});

const ready = new WeakSet<object>();

/**
 * Notes on the key collection of the MCP plugin that its endpoint runs a chat call as the person.
 * The config is the only place that the endpoint and the chat share.
 */
export function markPersonCalls<Options extends McpHostOptions>(options: Options): Options {
  const own = options.overrideApiKeyCollection;
  const wrapped = {
    ...options,
    overrideApiKeyCollection: (collection: CollectionConfig) =>
      marked(own ? own(collection) : collection),
  };

  ready.add(wrapped);

  return wrapped;
}

/** Whether the MCP endpoint of this site runs a chat call as the person who chats. */
export const runsPersonCalls = (config: { collections?: Array<{ custom?: unknown }> }): boolean =>
  !!config.collections?.some(({ custom }) => isRecord(custom) && custom[MARK] === true);

/** The options of an MCP plugin that the site did not pass through `withContentAgent`. */
function withPersonCalls(options: McpHostOptions): McpHostOptions {
  const own = options.overrideAuth;

  return markPersonCalls({
    ...options,
    overrideAuth: async (req, getDefaultMcpAccessSettings) => {
      const settings: unknown = await (own
        ? own(req, getDefaultMcpAccessSettings)
        : getDefaultMcpAccessSettings());

      return isRecord(settings) && requestOrigin(req) === "chat"
        ? settingsOfPerson(req, settings)
        : settings;
    },
  });
}

type McpPlugin = Plugin & { slug: string; options: McpHostOptions };

const isMcpPlugin = (plugin: Plugin): plugin is McpPlugin =>
  "slug" in plugin && plugin.slug === MCP_PLUGIN && "options" in plugin && isRecord(plugin.options);

/**
 * Makes the MCP endpoint of the site run each chat call as the person who chats, also on a site
 * that does not use `withContentAgent`. It needs a version of the MCP plugin that shows its options
 * to other plugins. On an older one the config comes back as it is.
 */
export function wrapMcpPlugin(config: Config): Config {
  const plugin = config.plugins?.find(isMcpPlugin);

  if (!plugin || ready.has(plugin.options)) return config;
  // Payload runs the MCP plugin later, by its `order`. An endpoint that is there already belongs
  // to the site or to another plugin and holds its own options, so it stays as it is.
  if (config.endpoints?.some(({ path }) => path === "/mcp")) return config;
  // The plugin reads this object when it runs.
  Object.assign(plugin.options, withPersonCalls(plugin.options));
  ready.add(plugin.options);

  return config;
}
