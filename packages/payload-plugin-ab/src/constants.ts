export const AB_VARIANT_OF_FIELD = "_abVariantOf";
export const AB_PASS_PERCENTAGE_FIELD = "_abPassPercentage";
export const AB_PENDING_PERCENTAGES_FIELD = "_abPendingPercentages";
export const DEFAULT_SLUG_FIELD = "slug";

export const AB_MAX_VARIANT_TOTAL = 99;
export const AB_INITIAL_PERCENTAGE = 1;

export const AB_PENDING_CONTEXT_KEY = "abPendingPercentages";
export const AB_PREVIOUS_PARENTS_CONTEXT_KEY = "abPreviousParents";
export const AB_CASCADE_CONTEXT_KEY = "abCascade";
export const AB_INHERITED_CONTEXT_KEY = "abInheritedData";
/** `WORKFLOW_BYPASS` of payload-plugin-workflows. */
export const WORKFLOW_BYPASS_CONTEXT_KEY = "workflowBypass";
export const AB_NEW_SLUG_CONTEXT_KEY = "abNewVariantSlug";
export const RESTORING_VERSION_CONTEXT_KEY = "isRestoringVersion";

export const AB_EXPERIMENTS_SLUG = "ab-experiments";
export const AB_MANIFEST_GLOBAL_SLUG = "_abManifest";

export const PLUGIN_NAME = "payload-plugin-ab";
export const GUARD_NAME = "ab";

export const AB_DIMENSION_PARAMS = {
  experiment: "fr_ab_experiment",
  variant: "fr_ab_variant",
  visitorId: "fr_ab_visitor_id",
} as const;
