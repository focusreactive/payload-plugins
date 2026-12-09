import { TranslatorConfigError } from "../../../core/errors/index.js";

import { builtInOf } from "./builtInRegistry.js";
import { refuseABadModuleName } from "./moduleName.js";
import { moduleContextFor } from "./moduleContextFor.js";
import type { PluginConfigBuilder } from "./PluginConfigBuilder.js";
import type { TranslationModule } from "./TranslationModule.interface.js";
import { RightTable } from "./RightTable.js";

const isAPromise = (value: unknown): boolean => {
  return typeof value === "object" && value !== null && "then" in value;
};

function setUpModule(
  module: TranslationModule,
  builder: PluginConfigBuilder,
  rights: RightTable
): void {
  const builtIn = builtInOf(module);
  if (!builtIn) refuseABadModuleName(module.name);

  const ctx = moduleContextFor({
    moduleName: module.name,
    isBuiltIn: builtIn !== undefined,
    settings: builder.settings,
    collections: builder.collections.map((collection) => collection.slug),
    rights,
    register: (endpoint, owner) => builder.addGuardedEndpoint(endpoint, owner),
  });

  if (builtIn) {
    builtIn.setup(ctx, builder);
    return;
  }
  const returned: unknown = module.setup?.(ctx);
  if (isAPromise(returned)) {
    throw new TranslatorConfigError(
      `payload-plugin-translator: the setup of module "${module.name}" returned a promise. ` +
        "Setup is synchronous: routes and rights are collected before the config is read."
    );
  }
}

export function setUpModules(
  chain: readonly TranslationModule[],
  builder: PluginConfigBuilder
): RightTable {
  const { access } = builder;
  const rights = new RightTable(
    access.translate,
    chain.map((member) => ({
      name: member.name,
      rights: builtInOf(member)?.rightsFromAccess?.(access) ?? member.rights ?? {},
    }))
  );
  for (const member of chain) setUpModule(member, builder, rights);
  return rights;
}
