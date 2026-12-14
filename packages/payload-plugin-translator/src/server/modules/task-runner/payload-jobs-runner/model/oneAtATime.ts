import { TranslatorConfigError } from "../../../../../core/errors/index.js";
import type { PayloadJobsRunnerConfig } from "../config.js";

type HostJobs = { jobs?: { enableConcurrencyControl?: boolean } };

export const concurrencyOf = ({
  oneAtATime,
  queueName,
}: Pick<PayloadJobsRunnerConfig, "oneAtATime" | "queueName">) => {
  if (!oneAtATime) return {};
  return { concurrency: { key: () => queueName, exclusive: true } };
};

export const assertHostCanHoldOneAtATime = (
  { oneAtATime }: Pick<PayloadJobsRunnerConfig, "oneAtATime">,
  host: HostJobs
): void => {
  if (!oneAtATime || host.jobs?.enableConcurrencyControl === true) return;
  throw new TranslatorConfigError(
    "[payload-plugin-translator] oneAtATime needs `jobs.enableConcurrencyControl: true` in your Payload config. Setting it adds a column to the jobs table, so after you set it, create and run a database migration."
  );
};
