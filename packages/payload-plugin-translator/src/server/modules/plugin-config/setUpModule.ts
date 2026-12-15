import { TranslatorConfigError } from "../../../core/errors/index";

import { builtInOf } from "./builtInRegistry";
import { refuseABadModuleName } from "./moduleName";
import { moduleContextFor } from "./moduleContextFor";
import type { PluginConfigBuilder } from "./PluginConfigBuilder";
import type { TranslationModule } from "./TranslationModule.interface";
import { RightTable } from "./RightTable";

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
    collections: [...builder.managed.collections],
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
      rights: member.rights ?? {},
    }))
  );
  for (const member of chain) setUpModule(member, builder, rights);
  return rights;
}
