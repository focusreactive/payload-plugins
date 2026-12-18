import { GuardError } from "@focus-reactive/payload-plugin-guard";
import type { z } from "zod";
import { getResolvedPagesConfig } from "../config";
import { buildPageFilterContext } from "../services/pageFilter/buildPageFilterContext";
import { getSessionDetail } from "../services/queries/getSessionDetail";
import type { QueryArgs } from "./query";
import type { AnalyticsQuerySchema } from "./validateBody";

const SESSION_ID = /^[\w.:-]{1,128}$/u;

export const pageFilterOf = ({ req, caller }: QueryArgs<unknown>) =>
  buildPageFilterContext({ req, caller }, getResolvedPagesConfig());

export async function sessionOf(
  propertyId: string,
  args: QueryArgs<z.infer<typeof AnalyticsQuerySchema>>,
  sessionId: string | undefined
) {
  if (!(sessionId && SESSION_ID.test(sessionId))) {
    throw new GuardError(400, "session id is not valid");
  }
  return getSessionDetail(propertyId, sessionId, args.input, await pageFilterOf(args));
}
