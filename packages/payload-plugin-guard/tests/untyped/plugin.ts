import type {
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
  CollectionSlug,
  FieldHook,
  GlobalAfterChangeHook,
  GlobalSlug,
  PayloadRequest,
  Plugin,
} from "payload";

import {
  caller,
  createGuardedPlugin,
  type Gate,
  type Guard,
  type GuardedPluginOptions,
  type HookArgs,
  type HookTools,
  type MachineHandlerArgs,
  type PanelHandlerArgs,
  project,
  system,
} from "../../src";

declare const req: PayloadRequest;
declare const collection: CollectionSlug;
declare const global: GlobalSlug;
const field = "_share";

export async function readOptions() {
  const sys = system(req, "read drafts for a type test", [collection, global]);
  await caller(req).find({ collection, draft: true, pagination: false });
  await sys.find({ collection, draft: true, pagination: false, where: { a: { equals: 1 } } });
  await caller(req).findByID({ collection, id: 1, draft: true, depth: 0 });
  await sys.update({ collection, id: 1, data: { [field]: 5 }, draft: true });
  await caller(req).duplicate({ collection, id: 1, draft: true, data: { [field]: 1 } });
  await sys.updateGlobal({ slug: global, data: { manifest: {} } });
}

interface Options<TData extends object = object> {
  collections: string[];
  build: () => TData;
  secret?: string;
}

const onChange =
  (label: string) =>
  async ({ doc, req: request, system: sys }: HookArgs<CollectionAfterChangeHook>) => {
    await sys(`${label}: count the plugin's documents`).count({ collection });
    request.payload.logger.info(label);
    return doc;
  };

const onField = ({ value, caller: as }: HookArgs<FieldHook>) => {
  void as;
  return value;
};

const stampAll = ({ data }: HookArgs<CollectionBeforeChangeHook>) => data;

const readWith = ({ caller: as }: HookTools) => as.count({ collection });

const countHandler = async ({ caller: as }: PanelHandlerArgs<undefined>) =>
  await as.count({ collection });

const register = (guard: Guard<"read">) => {
  guard.endpoint({
    kind: "panel",
    capability: "read",
    method: "get",
    path: "/count",
    handler: countHandler,
  });
};

const tick = async ({ system: sys }: MachineHandlerArgs<undefined>) =>
  project(await sys("count for a machine").count({ collection }), (count) => count);

const genericPlugin = createGuardedPlugin<Options, "read">({
  name: "generic",
  capabilities: ["read"],
  manages: (options) => options.collections,
  setup: ({ config, guard, options }) => {
    register(guard);
    guard.endpoint({
      kind: "machine",
      secret: options.secret,
      method: "get",
      path: "/tick",
      handler: tick,
    });
    const withHooks = (entity: CollectionConfig): CollectionConfig => ({
      ...entity,
      fields: entity.fields.map((entry) => ({
        ...entry,
        hooks: { beforeChange: [guard.hook(onField)] },
      })),
      hooks: {
        beforeChange: [...(entity.hooks?.beforeChange ?? []), guard.hook(stampAll)],
        afterChange: [guard.hook(onChange("generic"))],
      },
    });
    const globalHook = guard.hook<GlobalAfterChangeHook>(async (args) => {
      await readWith(args);
      return args.doc;
    });
    return {
      ...config,
      collections: (config.collections ?? []).map(withHooks),
      custom: { ...config.custom, globalHook },
    };
  },
});

export const exported: <TData extends object = object>(
  options: GuardedPluginOptions<Options<TData>, "read">
) => Plugin = genericPlugin;

declare const read: Gate;

exported<{ bucket: string }>({ collections: [], build: () => ({ bucket: "a" }), access: { read } });
// @ts-expect-error the type argument ties the options together
exported<{ bucket: string }>({ collections: [], build: () => ({ other: 1 }), access: { read } });
