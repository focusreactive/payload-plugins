import type { Payload } from "payload";

export const runDueSchedules = async (payload: Payload, queue: string) => {
  // security-allow local-api: the bearer secret authenticates the cron; each due job re-checks the user who scheduled it
  await payload.jobs.run({ overrideAccess: true, queue });
};
