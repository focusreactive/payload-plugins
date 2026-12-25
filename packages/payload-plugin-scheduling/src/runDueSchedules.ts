import type { Payload } from "payload";

export const runDueSchedules = async (payload: Payload, queue: string) => {
  // security-allow local-api: a bearer secret or a private function lets only the cron in; each due job re-checks the user who scheduled it
  await payload.jobs.run({ overrideAccess: true, queue });
};
