import type { Abilities } from "../../../../types/wire/TranslateKitConfig.js";
import type { TranslationScope } from "./DocumentEnqueue.types.js";

export type OfferedScope = Extract<TranslationScope["kind"], "behind" | "whole">;

export type RunOffer =
  | { readonly kind: "none" }
  | {
      readonly kind: "offered";
      readonly defaultTicked: boolean;
      readonly defaultScope: OfferedScope;
    };

export type OfferAbilities = Pick<Abilities, "translate" | "staleness">;
