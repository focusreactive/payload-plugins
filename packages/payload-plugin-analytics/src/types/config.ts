import type { GuardedPluginOptions } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import type { ANALYTICS_CAPABILITIES } from "../constants/access";
import type { Translations } from "../translations/types";
import type { AnalyticsLayoutConfigInput, BlockDefinition, BlockId } from "./layout";
import type { LeadActionsPluginConfig } from "./leadActions";

export interface Ga4Config {
  /** GA4 numeric Property ID — Data API. */
  propertyId: string;
  /** GA4 Measurement ID (G-XXXXXXX) — gtag.js. */
  measurementId: string;
  serviceAccount: {
    clientEmail: string;
    privateKey: string;
  };
}

export type AnalyticsCapability = (typeof ANALYTICS_CAPABILITIES)[number];

export type AnalyticsOptions = GuardedPluginOptions<AnalyticsPluginConfig, AnalyticsCapability>;

export interface AutoTrackLeadActionsConfig {
  phoneClicks?: boolean;
  emailClicks?: boolean;
  directionsClicks?: boolean;
  whatsappClicks?: boolean;
  telegramClicks?: boolean;
  formSubmits?: boolean;
}

export interface AbIntegrationConfig {
  /**
   * Slug of the AB plugin's experiments collection. Default: 'ab-experiments'.
   * Read with the user's own rights: the project's policy for it decides which experiments a user sees.
   */
  experimentsCollectionSlug?: string;
  dimensions?: {
    experiment?: string;
    variant?: string;
    visitorId?: string;
  };
  stats?: {
    alpha?: number;
    power?: number;
    srmThreshold?: number;
    srmWindowDays?: number;
  };
  /**
   * Win-rate qualification overrides. `alpha`/`power` are inherited from `stats`.
   * `mdeCeiling`: an experiment qualifies when its relative MDE ≤ this (default 0.20).
   * `sessionFloor`: per-bucket session floor to qualify and to crown a winner (default 100).
   */
  winRate?: {
    mdeCeiling?: number;
    sessionFloor?: number;
  };
  variantFields?: {
    variantOf?: string;
    passPercentage?: string;
    slug?: string;
    name?: string;
  };
}

export interface AnalyticsPluginConfig {
  disabled?: boolean;
  ga4: Ga4Config;
  leadActions?: LeadActionsPluginConfig;
  autoTrackLeadActions?: AutoTrackLeadActionsConfig;
  translations?: Translations;
  mocks?: boolean;
  blocks?: Record<BlockId, Partial<BlockDefinition>>;
  layout?: AnalyticsLayoutConfigInput;
  /**
   * Enables the A/B analytics tab. Presence of this block
   * turns the tab on; absence hides it. Reads the AB plugin's lifecycle
   * collection + fr_ab_* GA4 dimensions.
   */
  ab?: AbIntegrationConfig;
  pages?: PagesAnalyticsConfig;
}

export interface PagesCollectionConfig {
  slug: string;
  /** Enumerate only published docs (where _status = 'published'). Default true. */
  publishedOnly?: boolean;
  /** Doc field used as the display title (read at the default locale). Default "title". */
  titleField?: string;
}

export interface PagesAnalyticsConfig {
  /** Collections whose docs are public pages. String shorthand = { slug, publishedOnly:true }. */
  collections: Array<string | PagesCollectionConfig>;
  /** Stable refs for non-CMS routes (e.g. '__home'); always treated as existing. */
  syntheticRefs?: string[];
  /** Override GA4 custom-dimension api names. */
  dimensions?: {
    pageRef?: string;
    contentLocale?: string;
  };
  /**
   * Resolve a display path for a page ref ("collection:id" or a synthetic ref like "__home").
   * Called only for synthetic refs and for pages the user may read; read with `overrideAccess: false`.
   */
  resolvePagePath?: (ref: string, req: PayloadRequest) => string | Promise<string>;
}
