import type { ConfigModifier } from "../../../types/ConfigModifier";

import {
  DEFAULT_RUNS_SLUG,
  ensureRunRecordCollectionRegistered,
  isRunRecordCollection,
} from "./RunRecord.collection";
import { injectRunRecordCleanup } from "./RunRecordCleanup.hook";
import { PayloadRunRecordStore } from "./RunRecord.store";
import type { RunRecordStoreFactory } from "./RunRecordStore.interface";
import { assertRunRecordSlugFree } from "./slugGuard";

type RunsOption = { slug?: string } | undefined;

type RunRecordContribution = {
  storeFactory: RunRecordStoreFactory;
  refuseACollidingSlug: ConfigModifier;
  addTheCollection: ConfigModifier;
  cleanUpOnDelete: (managedSlugs: ReadonlySet<string>) => ConfigModifier;
};

export function configureRunRecord(option: RunsOption): RunRecordContribution {
  const slug = option?.slug || DEFAULT_RUNS_SLUG;

  const storeFactory: RunRecordStoreFactory = (payload, scope) =>
    new PayloadRunRecordStore(payload, slug, scope);

  const refuseACollidingSlug: ConfigModifier = (config) => {
    const theHostsOwn = (config.collections ?? []).filter(
      (collection) => !isRunRecordCollection(collection)
    );
    assertRunRecordSlugFree(slug, theHostsOwn);
    return config;
  };

  const addTheCollection: ConfigModifier = (config) => {
    ensureRunRecordCollectionRegistered(config, slug);
    return config;
  };

  const cleanUpOnDelete =
    (managedSlugs: ReadonlySet<string>): ConfigModifier =>
    (config) => {
      injectRunRecordCleanup(config, managedSlugs, storeFactory, slug);
      return config;
    };

  return { storeFactory, refuseACollidingSlug, addTheCollection, cleanUpOnDelete };
}
