import {
  createGuardedPlugin,
  type GuardedPluginOptions,
} from "@focus-reactive/payload-plugin-guard";
import type { CollectionConfig, Plugin } from "payload";

import { build } from "./endpoints/build";
import { discard } from "./endpoints/discard";
import { log } from "./endpoints/log";
import { publish } from "./endpoints/publish";
import { status } from "./endpoints/status";
import { parseDeploy, parseTarget } from "./endpoints/target";
import {
  BUILDS_SLUG,
  BUTTON_COMPONENT,
  CAPABILITIES,
  LOCKS_SLUG,
  PLUGIN_NAME,
} from "./lib/constants";
import { registerNetlifyTools } from "./mcp/tools";
import type { NetlifyDeployCapability, NetlifyDeployOptions } from "./types";

const button = (placement: "document" | "header") => ({
  path: BUTTON_COMPONENT,
  clientProps: { placement },
});

// Beside Save: the document controls render inside the form, so the button sees unsaved edits.
const withButton = (collection: CollectionConfig): CollectionConfig => ({
  ...collection,
  admin: {
    ...collection.admin,
    components: {
      ...collection.admin?.components,
      edit: {
        ...collection.admin?.components?.edit,
        beforeDocumentControls: [
          ...(collection.admin?.components?.edit?.beforeDocumentControls ?? []),
          button("document"),
        ],
      },
    },
  },
});

const bookkeeping = { hidden: true, group: "System" };

export const netlifyDeployPlugin: (
  options: GuardedPluginOptions<NetlifyDeployOptions, NetlifyDeployCapability>
) => Plugin = createGuardedPlugin<NetlifyDeployOptions, NetlifyDeployCapability>({
  name: PLUGIN_NAME,
  capabilities: CAPABILITIES,
  owns: () => ({ collections: [LOCKS_SLUG, BUILDS_SLUG] }),
  manages: (options) => options.collections ?? [],
  setup: ({ config, options, guard }) => {
    const target = parseTarget(guard.slug);
    const deploy = parseDeploy(guard.slug);
    guard.endpoint({
      kind: "panel",
      capability: "viewStatus",
      method: "get",
      path: "/status",
      input: target,
      handler: status(options),
    });
    guard.endpoint({
      kind: "panel",
      capability: "viewLog",
      method: "get",
      path: "/log",
      input: deploy,
      handler: log(options),
    });
    guard.endpoint({
      kind: "panel",
      capability: "build",
      method: "post",
      path: "/build",
      input: target,
      handler: (args) => build(options)({ ...args, startedBy: args.principal.user.id }),
    });
    guard.endpoint({
      kind: "panel",
      capability: "discard",
      method: "post",
      path: "/discard",
      input: deploy,
      handler: discard(options),
    });
    guard.endpoint({
      kind: "panel",
      capability: "publish",
      method: "post",
      path: "/publish",
      input: deploy,
      handler: publish(options),
    });

    registerNetlifyTools(guard, options);

    return {
      ...config,
      collections: [
        ...(config.collections ?? []).map((collection) =>
          options.collections?.includes(collection.slug) ? withButton(collection) : collection
        ),
        guard.collection({
          slug: LOCKS_SLUG,
          locked: ["create", "update", "delete"],
          admin: bookkeeping,
          fields: [{ name: "site", type: "text", required: true, unique: true }],
        }),
        guard.collection({
          slug: BUILDS_SLUG,
          locked: ["create", "update", "delete"],
          admin: bookkeeping,
          fields: [
            { name: "deployId", type: "text", required: true, unique: true },
            { name: "startedBy", type: "json", required: true },
          ],
        }),
      ],
      admin: options.header
        ? {
            ...config.admin,
            components: {
              ...config.admin?.components,
              actions: [...(config.admin?.components?.actions ?? []), button("header")],
            },
          }
        : config.admin,
    };
  },
});
