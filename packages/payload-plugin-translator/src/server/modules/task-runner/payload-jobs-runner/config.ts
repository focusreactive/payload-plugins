/**
 * The collection Payload keeps its jobs in; it hard-codes the slug, so no option names another.
 */
export const JOBS_COLLECTION = "payload-jobs";

export type AutoRunConfig = {
  /** @default '* * * * *' — every minute */
  cron?: string;
  /** Jobs taken per autorun tick. @default 50 */
  limit?: number;
};

export type PayloadJobsRunnerOptions = {
  /** @default 'translate_document' */
  taskName?: string;
  /** @default 'translations' */
  queueName?: string;
  /**
   * `false` where no cron runs (Vercel and other serverless): jobs then queue and wait for an
   * external driver.
   * @default { cron: '* * * * *', limit: 50 }
   */
  autoRun?: false | AutoRunConfig;
  /**
   * How long (ms) a job may hold `processing: true` before the lock counts as stale and the job may
   * be re-run. MUST exceed the longest a single document translation can legitimately take, or an
   * in-flight job is reclaimed and the document translated twice.
   * @default 300000 (5 minutes)
   */
  staleJobTimeoutMs?: number;
  retries?: {
    attempts?: number;
    backoff?: { delay?: number; type: "exponential" | "fixed" };
  };
  /**
   * Run one translation at a time per queue: while one is running, the next waits its turn. The
   * host must set `jobs.enableConcurrencyControl: true` and migrate its database; the plugin
   * throws at config build when that flag is not on. Two workers waking at the same moment can
   * still start one translation each.
   * @since 2.1.0
   * @default false
   */
  oneAtATime?: boolean;
};

export type PayloadJobsRunnerConfig = {
  taskName: string;
  workflowName: string;
  queueName: string;
  autoRun: false | Required<AutoRunConfig>;
  staleJobTimeoutMs: number;
  retries?: PayloadJobsRunnerOptions["retries"];
  oneAtATime: boolean;
};
