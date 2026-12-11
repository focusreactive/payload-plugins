import type { CollectionConfig, GlobalConfig, Payload } from "payload";
import { hasAutosaveEnabled, hasDraftsEnabled, hasLocalizeStatusEnabled } from "payload/shared";

import type { World } from "../../../core/domain/world/index.js";
import { resolveWorld } from "../../../core/domain/world/index.js";
import type { PreviousPublishedAsk } from "./PreviousPublished.types.js";

import { previousPublished } from "./previousPublished.js";
import type { RegisteredTarget } from "./RegisteredConfig.types.js";
import { registeredConfigOf } from "./registeredConfigOf.js";

declare const minted: unique symbol;

export type VersionRead = {
  readonly draft: boolean;
  readonly fallbackLocale: false;
} & { readonly [minted]: true };

export type CollectionVersions = {
  readonly versions?: CollectionConfig["versions"] | GlobalConfig["versions"];
};

/** Why this plugin cannot serve a collection, in the sentence the refusal shows. */
type UnsupportedWorld = string;

/** The experiments a host opts into, of which only this one changes what a version means. */
export type HostExperiments = {
  readonly localizeStatus?: boolean;
};

export type NamedCollection = CollectionVersions & {
  readonly slug: string;
  readonly kind?: "collection" | "global";
};

/**
 * `null` when this plugin can serve the collection.
 *
 * Both halves of the condition are read because Payload clears a collection's own
 * `localizeStatus` while sanitizing the config whenever the host has not opted into the
 * experiment — and a plugin runs before that, so a caller holding the raw collection would
 * otherwise refuse a setting Payload is about to turn off.
 */
export const unsupportedWorldOf = (
  collection: NamedCollection,
  experiments: HostExperiments | undefined
): UnsupportedWorld | null => {
  if (!experiments?.localizeStatus || !hasLocalizeStatusEnabled(collection)) return null;

  const kind = collection.kind ?? "collection";
  return (
    `${kind} "${collection.slug}" enables \`versions.drafts.localizeStatus\`, which the ` +
    "translator cannot serve: it makes `_status` a value per locale, while the publish gate and " +
    "the comparison against the last publish both read one status for the document. Turn that " +
    `setting off for this ${kind}, or stop passing the ${kind} to the translator.`
  );
};

const mintedRead = (draft: boolean): VersionRead =>
  ({ draft, fallbackLocale: false }) as VersionRead;

const READS = {
  latest: mintedRead(true),
  published: mintedRead(false),
} as const;

type LayeredOf<Read> = Extract<World<Read>, { kind: "layered" }>;
type SingleLayerOf<Read> = Extract<World<Read>, { kind: "single-layer" }>;

/** The core world, widened here with the one read that needs Payload rather than an argument. */
export type CollectionWorld =
  | (LayeredOf<VersionRead> & {
      readonly previousPublished: (
        ask: PreviousPublishedAsk
      ) => Promise<Record<string, unknown> | null>;
    })
  | SingleLayerOf<VersionRead>;

export function worldOfCollection(collection: CollectionVersions): CollectionWorld {
  const world = resolveWorld(
    { drafts: hasDraftsEnabled(collection), autosave: hasAutosaveEnabled(collection) },
    READS
  );

  return world.kind === "single-layer" ? world : { ...world, previousPublished };
}

const NOT_REGISTERED: CollectionVersions = {};

export const worldOfRegistered = (payload: Payload, target: RegisteredTarget): CollectionWorld => {
  return worldOfCollection(registeredConfigOf(payload, target) ?? NOT_REGISTERED);
};

export const latestOf = (payload: Payload, target: RegisteredTarget): VersionRead => {
  return worldOfRegistered(payload, target).read.latest;
};
