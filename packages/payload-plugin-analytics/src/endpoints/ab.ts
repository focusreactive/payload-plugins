import { GuardError, type Guard } from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";
import { getPluginConfig } from "../config";
import { type ResolvedAbConfig, resolveAbConfig } from "../config/resolveAbConfig";
import { getAbExperimentRecordByKey } from "../services/queries/getAbExperimentRecords";
import { getAbExperimentStats } from "../services/queries/getAbExperimentStats";
import { getAbOverview } from "../services/queries/getAbOverview";
import { getAbTimeSeries } from "../services/queries/getAbTimeSeries";
import {
  shapeExposure,
  shapeHeader,
  shapeLeadBreakdown,
  shapeOutcome,
} from "../services/queries/shapeAbPanels";
import type { AbExperimentQuery } from "../types/ab";
import type { AnalyticsCapability } from "../types/config";
import { abSetupGate } from "./ab/shared";
import { type QueryArgs, registerQuery, registerQueryTool } from "./query";
import { AbExperimentQuerySchema, AnalyticsQuerySchema } from "./validateBody";

// GA4 without the A/B custom dimensions answers with an error; the tab shows what is missing.
const orSetupGate = async <T>(run: () => Promise<T>, fallback: (missing: string[]) => unknown) => {
  try {
    return await run();
  } catch (error) {
    const gate = abSetupGate(error);
    if (gate) return fallback(gate.missing);
    throw error;
  }
};

const abConfig = (): ResolvedAbConfig => {
  const ab = resolveAbConfig(getPluginConfig().ab);
  if (!ab) throw new GuardError(404, "A/B analytics is not configured");
  return ab;
};

// An experiment's results are shown only to a caller who may read its record.
const experiment = async ({ input, req, caller }: QueryArgs<AbExperimentQuery>) => {
  const ab = abConfig();
  const record = await getAbExperimentRecordByKey(ab.experimentsCollectionSlug, input.manifestKey, {
    req,
    caller,
  });
  if (!record) throw new GuardError(404, "No such experiment");
  return { ab, record };
};

type Found = Awaited<ReturnType<typeof experiment>>;
type Args = QueryArgs<AbExperimentQuery>;

const statsOf = (args: Args, { record }: Found) => getAbExperimentStats(record, args.input, args);

const EXPERIMENT_PANELS: Record<
  string,
  {
    panel: (args: Args, found: Found) => Promise<unknown>;
    fallback: (missing: string[], args: Args, ab: ResolvedAbConfig) => unknown;
  }
> = {
  header: {
    panel: async (args, found) =>
      shapeHeader(await statsOf(args, found), found.ab, args.input.manifestKey, null),
    fallback: (_missing, args, ab) => ({
      manifestKey: args.input.manifestKey,
      parentTitle: null,
      startedAt: null,
      daysRunning: null,
      variantCount: 0,
      mdeRelative: null,
      mdeCeiling: ab.winRate.mdeCeiling,
    }),
  },
  exposure: {
    panel: async (args, found) => shapeExposure(await statsOf(args, found), found.ab),
    fallback: (missing) => ({ buckets: [], srmPassed: true, srmPValue: 1, missing }),
  },
  outcome: {
    panel: async (args, found) => shapeOutcome(await statsOf(args, found), found.ab),
    fallback: (missing, _args, ab) => ({
      rows: [],
      winnerBucket: null,
      leaderBucket: null,
      alpha: ab.stats.alpha,
      sessionFloor: ab.winRate.sessionFloor,
      missing,
    }),
  },
  timeseries: {
    panel: (args) => getAbTimeSeries(args.input.manifestKey, args.input),
    fallback: (missing) => ({ series: [], significanceDates: {}, missing }),
  },
  "lead-breakdown": {
    panel: async (args, found) => shapeLeadBreakdown(await statsOf(args, found)),
    fallback: (missing) => ({ buckets: [], rows: [], missing }),
  },
};

const EMPTY_KPIS = {
  activeExperiments: 0,
  variantsLive: 0,
  exposedSessions: 0,
  leadConversions: 0,
  avgAgeDays: 0,
  needingAttention: 0,
};

export function registerAbEndpoints(guard: Guard<AnalyticsCapability>): void {
  const capability = "viewAbResults";

  registerQuery(guard, {
    path: "/ab/kpis",
    capability,
    schema: AnalyticsQuerySchema,
    tool: {
      name: "getAbKpis",
      description:
        "Totals over all A/B experiments for a date range: active, live variants, exposed sessions, conversions, needing attention.",
      parameters: AnalyticsQuerySchema.shape,
    },
    run: ({ input, req, caller }) =>
      orSetupGate(
        async () => (await getAbOverview(input, { req, caller })).kpis,
        (missing) => ({ ...EMPTY_KPIS, missing })
      ),
  });

  registerQuery(guard, {
    path: "/ab/experiments",
    capability,
    schema: AnalyticsQuerySchema,
    tool: {
      name: "listAbExperiments",
      description: "Lists A/B experiments with their results for a date range.",
      parameters: AnalyticsQuerySchema.shape,
    },
    run: ({ input, req, caller }) =>
      orSetupGate(
        async () => ({ rows: (await getAbOverview(input, { req, caller })).rows }),
        (missing) => ({ rows: [], missing })
      ),
  });

  const ExperimentToolSchema = AbExperimentQuerySchema.extend({
    panel: z.enum(Object.keys(EXPERIMENT_PANELS) as [string, ...string[]]),
  });
  registerQueryTool(guard, {
    capability,
    schema: ExperimentToolSchema,
    tool: {
      name: "getAbExperiment",
      description:
        "One panel of one A/B experiment's results: header, exposure, outcome, timeseries or lead-breakdown.",
      parameters: ExperimentToolSchema.shape,
    },
    run: async (args) => {
      const entry = EXPERIMENT_PANELS[args.input.panel];
      if (!entry) throw new GuardError(400, "panel is not valid");
      const { panel, fallback } = entry;
      const found = await experiment(args);
      return orSetupGate(
        () => panel(args, found),
        (missing) => fallback(missing, args, found.ab)
      );
    },
  });

  for (const [name, { panel, fallback }] of Object.entries(EXPERIMENT_PANELS)) {
    registerQuery(guard, {
      path: `/ab/experiment/${name}`,
      capability,
      schema: AbExperimentQuerySchema,
      run: async (args) => {
        const found = await experiment(args);
        return orSetupGate(
          () => panel(args, found),
          (missing) => fallback(missing, args, found.ab)
        );
      },
    });
  }
}
