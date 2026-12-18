import type { Guard } from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";
import { registerQueryTool } from "../endpoints/query";
import { pageFilterOf, sessionOf } from "../endpoints/shared";
import {
  AnalyticsQuerySchema,
  JourneysQuerySchema,
  SessionsListQuerySchema,
  TopNQuerySchema,
} from "../endpoints/validateBody";
import { getJourneys } from "../services/queries/getJourneys";
import { getKpis } from "../services/queries/getKpis";
import { getLeadActions } from "../services/queries/getLeadActions";
import { getTopCountries } from "../services/queries/getTopCountries";
import { getTopDevices } from "../services/queries/getTopDevices";
import { getTopEvents } from "../services/queries/getTopEvents";
import { getTopPages } from "../services/queries/getTopPages";
import { getTopSources } from "../services/queries/getTopSources";
import { listSessions } from "../services/queries/listSessions";
import type { AnalyticsCapability } from "../types/config";
import { MAX_SESSIONS_PER_CALL } from "./skill";

const TOP_DIMENSIONS = ["pages", "events", "sources", "devices", "countries", "cities"] as const;
const MAX_SESSION_ID_LENGTH = 128;

const TopToolSchema = TopNQuerySchema.extend({ by: z.enum(TOP_DIMENSIONS) });
const SessionToolSchema = AnalyticsQuerySchema.extend({
  sessionId: z.string().max(MAX_SESSION_ID_LENGTH),
});

type PageFilter = Awaited<ReturnType<typeof pageFilterOf>>;

const topOf = (
  propertyId: string,
  { by, ...input }: z.infer<typeof TopToolSchema>,
  pageFilter: PageFilter
) => {
  switch (by) {
    case "pages":
      return getTopPages(propertyId, input, pageFilter);
    case "events":
      return getTopEvents(propertyId, input, pageFilter);
    case "sources":
      return getTopSources(propertyId, input, pageFilter);
    case "devices":
      return getTopDevices(propertyId, input, pageFilter);
    default:
      return getTopCountries(
        propertyId,
        { ...input, dimension: by === "cities" ? "city" : "country" },
        pageFilter
      );
  }
};

interface OverviewTool<I> {
  name: string;
  description: string;
  schema: z.ZodType<I>;
  parameters: z.ZodRawShape;
  query: (propertyId: string, input: I, pageFilter: PageFilter) => Promise<unknown>;
  capability?: AnalyticsCapability;
}

const JOURNEY_PARAMETERS = JourneysQuerySchema.omit({ sampleLimit: true }).shape;
const SESSIONS_PARAMETERS = {
  ...SessionsListQuerySchema.shape,
  limit: z.number().int().min(1).max(MAX_SESSIONS_PER_CALL).optional(),
};

export function registerAnalyticsTools(guard: Guard<AnalyticsCapability>, propertyId: string) {
  const overview = <I>({
    name,
    description,
    schema,
    parameters,
    query,
    capability = "viewAnalytics",
  }: OverviewTool<I>) =>
    registerQueryTool(guard, {
      capability,
      schema,
      tool: { name, description, parameters },
      run: async (args) => query(propertyId, args.input, await pageFilterOf(args)),
    });

  overview({
    name: "getKpis",
    description:
      "Site totals for a date range: users, sessions, pageviews, bounce rate, engagement, conversions. Read the analytics skill first.",
    schema: AnalyticsQuerySchema,
    parameters: AnalyticsQuerySchema.shape,
    query: getKpis,
  });
  overview({
    name: "getLeadActions",
    description: "Lead actions (calls, emails, form submits) for a date range, by type and page.",
    schema: AnalyticsQuerySchema,
    parameters: AnalyticsQuerySchema.shape,
    query: getLeadActions,
  });
  overview({
    name: "getJourneys",
    description: "The most common visitor paths through the site for a date range.",
    schema: JourneysQuerySchema,
    parameters: JOURNEY_PARAMETERS,
    query: getJourneys,
  });
  overview({
    name: "listSessions",
    description:
      "Lists visitor sessions for a date range, newest first, with optional filters. Pass the answer's cursor to read the next page.",
    schema: SessionsListQuerySchema,
    parameters: SESSIONS_PARAMETERS,
    query: listSessions,
    capability: "viewSessions",
  });
  overview({
    name: "getTop",
    description:
      "Top pages, events, traffic sources, devices, countries or cities for a date range.",
    schema: TopToolSchema,
    parameters: TopToolSchema.shape,
    query: topOf,
  });

  registerQueryTool(guard, {
    capability: "viewSessions",
    schema: SessionToolSchema,
    tool: {
      name: "getSession",
      description: "One visitor session as a timeline of its pages and events.",
      parameters: SessionToolSchema.shape,
    },
    run: (args) => sessionOf(propertyId, args, args.input.sessionId),
  });
}
