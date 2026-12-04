import { GuardError, type Guard } from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";
import { customBlockEndpointPath } from "../constants/endpoints";
import { getResolvedPagesConfig } from "../config";
import { createScopedGa4Client } from "../services/ga4DataClient/scopedClient";
import { buildPageFilterContext } from "../services/pageFilter/buildPageFilterContext";
import { getJourneys } from "../services/queries/getJourneys";
import { getKpis } from "../services/queries/getKpis";
import { getLeadActions } from "../services/queries/getLeadActions";
import { getSessionDetail } from "../services/queries/getSessionDetail";
import { getTopCountries } from "../services/queries/getTopCountries";
import { getTopDevices } from "../services/queries/getTopDevices";
import { getTopEvents } from "../services/queries/getTopEvents";
import { getTopPages } from "../services/queries/getTopPages";
import { getTopSources } from "../services/queries/getTopSources";
import { listSessions } from "../services/queries/listSessions";
import type { AnalyticsCapability, AnalyticsPluginConfig } from "../types/config";
import type { BlockDefinition, BlockId } from "../types/layout";
import { registerAbEndpoints } from "./ab";
import { type QueryArgs, registerQuery } from "./query";
import {
  AnalyticsQuerySchema,
  JourneysQuerySchema,
  SessionsListQuerySchema,
  TopCountriesQuerySchema,
  TopNQuerySchema,
} from "./validateBody";

const SESSION_ID = /^[\w.:-]{1,128}$/u;

const pageFilterOf = ({ req, caller }: QueryArgs<unknown>) =>
  buildPageFilterContext({ req, caller }, getResolvedPagesConfig());

export function registerEndpoints(
  guard: Guard<AnalyticsCapability>,
  config: AnalyticsPluginConfig,
  registry: Record<BlockId, BlockDefinition> = {}
): void {
  const { propertyId } = config.ga4;
  const overview = <I extends z.infer<typeof AnalyticsQuerySchema>>(
    path: string,
    schema: z.ZodType<I>,
    query: (
      propertyId: string,
      input: I,
      pageFilter: Awaited<ReturnType<typeof pageFilterOf>>
    ) => Promise<unknown>,
    capability: AnalyticsCapability = "viewAnalytics"
  ) =>
    registerQuery(guard, {
      path,
      capability,
      schema,
      run: async (args) => query(propertyId, args.input, await pageFilterOf(args)),
    });

  overview("/kpis", AnalyticsQuerySchema, getKpis);
  overview("/top-pages", TopNQuerySchema, getTopPages);
  overview("/top-events", TopNQuerySchema, getTopEvents);
  overview("/top-sources", TopNQuerySchema, getTopSources);
  overview("/top-devices", TopNQuerySchema, getTopDevices);
  overview("/top-countries", TopCountriesQuerySchema, getTopCountries);
  overview("/lead-actions", AnalyticsQuerySchema, getLeadActions);
  overview("/journeys", JourneysQuerySchema, getJourneys);
  overview("/sessions", SessionsListQuerySchema, listSessions, "viewSessions");

  registerQuery(guard, {
    path: "/sessions/:id",
    capability: "viewSessions",
    schema: AnalyticsQuerySchema,
    run: async (args) => {
      const sessionId = args.params.id;
      if (!(sessionId && SESSION_ID.test(sessionId))) {
        throw new GuardError(400, "session id is not valid");
      }
      return getSessionDetail(propertyId, sessionId, args.input, await pageFilterOf(args));
    },
  });

  for (const [blockId, definition] of Object.entries(registry)) {
    const { fetch } = definition;
    if (!fetch) continue;
    registerQuery(guard, {
      path: customBlockEndpointPath(blockId).replace(/^\/analytics/u, ""),
      capability: "viewAnalytics",
      schema: AnalyticsQuerySchema,
      run: ({ input, req }) =>
        fetch({
          dateRange: input.dateRange,
          comparison: input.comparison ?? { kind: "none" },
          ga4: createScopedGa4Client(propertyId),
          req,
        }),
    });
  }

  if (config.ab) registerAbEndpoints(guard);
}
