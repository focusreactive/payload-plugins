import type { Payload, Where } from "payload";

import type { TaskRunner } from "../TaskRunner.interface.js";
import type { TaskRunnerContext } from "../TaskRunnerProvider.interface.js";
import type { EnqueueAssignment, RunResult } from "../types.js";
import { JOBS_COLLECTION, type PayloadJobsRunnerConfig } from "./config.js";
import { retryJobs } from "./retryJobs.js";
import { runGroupKey } from "./runGroup.js";
import {
  OPEN_JOB_FIELDS,
  type PayloadJob,
  type StoredWorkflowInput,
  findOwnJobs,
  ofHandles,
  ownJobs,
  pointerOf,
  reclaimStaleJobs,
} from "./store/index.js";
import { owedOnCancel } from "./model/index.js";
import {
  askOf,
  type AuthorisedHandle,
  type AuthorisedWork,
} from "../../../shared/access/authorised.js";
import { type RequestScope, freshReq } from "../../../shared/payload/RequestScope.shapes.js";

const ENQUEUE_CONCURRENCY = 10;

type QueueWorkflow = (args: {
  workflow: string;
  queue: string;
  waitUntil?: Date;
  input: StoredWorkflowInput;
  req?: { transactionID?: string | number };
}) => Promise<{ id?: unknown } | undefined>;

export class PayloadJobsTaskRunner implements TaskRunner {
  private readonly payload: Payload;
  private readonly config: PayloadJobsRunnerConfig;
  private readonly context: TaskRunnerContext;

  constructor(payload: Payload, config: PayloadJobsRunnerConfig, context: TaskRunnerContext) {
    this.payload = payload;
    this.config = config;
    this.context = context;
  }

  async enqueue(tasks: AuthorisedWork[], scope: RequestScope = {}): Promise<EnqueueAssignment[]> {
    const byRunGroup = new Map<string, AuthorisedWork[]>();
    for (const task of tasks) {
      const key = runGroupKey(task);
      const group = byRunGroup.get(key) ?? [];
      group.push(task);
      byRunGroup.set(key, group);
    }

    const groups = [...byRunGroup.values()];
    const assigned: EnqueueAssignment[] = [];
    for (let i = 0; i < groups.length; i += ENQUEUE_CONCURRENCY) {
      const served = await Promise.all(
        groups.slice(i, i + ENQUEUE_CONCURRENCY).map((group) => this.serve(group, scope))
      );
      for (const entries of served) assigned.push(...entries);
    }
    return assigned;
  }

  /**
   * One run per request group, named by this plugin rather than by the queue.
   *
   * The `queued` reports must land before the job is queued: a cron that picks the job up first
   * finds no record, translates nothing, and leaves a row that is never settled — which blocks the
   * document for good.
   */
  private async serve(group: AuthorisedWork[], scope: RequestScope): Promise<EnqueueAssignment[]> {
    const [first] = group;
    const asked = new Map(group.map((work) => [work.targetLng, work]));
    const locales = [...asked.keys()];
    const handle = crypto.randomUUID();

    for (const [targetLng, work] of asked) {
      await this.context.report(
        this.payload,
        { handle, targetLng },
        { state: "queued", work },
        scope
      );
    }

    await this.queueWorkflow(handle, locales, askOf(first).waitUntil, scope);

    return [...asked.values()].map((work) => ({ work, handle }));
  }

  private async queueWorkflow(
    handle: string,
    locales: string[],
    waitUntil: Date | undefined,
    scope: RequestScope
  ): Promise<void> {
    const queueJob = this.payload.jobs.queue as unknown as QueueWorkflow;
    await queueJob({
      workflow: this.config.workflowName,
      queue: this.config.queueName,
      waitUntil,
      input: { handle, locales },
      req: freshReq(scope),
    });
  }

  async stop(handles: string[]): Promise<void> {
    if (handles.length === 0) return;

    const jobs = await findOwnJobs(this.payload, this.config.workflowName, ofHandles(handles));
    for (const job of jobs) {
      const pointer = pointerOf(job);
      if (!pointer) continue;
      for (const targetLng of owedOnCancel(job, pointer.locales)) {
        await this.context.report(
          this.payload,
          { handle: pointer.handle, targetLng },
          { state: "cancelled" }
        );
      }
    }

    const ids = jobs.map((job) => job.id);
    if (ids.length === 0) return;

    const stopped: Where = { and: [ownJobs(this.config.workflowName), { id: { in: ids } }] };
    await this.payload.jobs.cancel({ where: stopped, queue: this.config.queueName });
    // security-allow local-api: Payload's jobs collection, narrowed by ownJobs() to the jobs this plugin queued
    await this.payload.delete({ collection: JOBS_COLLECTION, where: stopped });
  }

  async run(handle: string): Promise<RunResult> {
    const job = await this.findJobByHandle(handle);
    if (!job) {
      return { success: false, error: "not_found" };
    }
    if (job.completedAt) {
      return { success: false, error: "already_completed" };
    }
    if (job.processing && !this.isStale(job.updatedAt)) {
      return { success: false, error: "already_running" };
    }
    await this.clearPickerBlockers(job.id);

    const result = await this.payload.jobs.run({
      queue: this.config.queueName,
      where: { id: { equals: job.id } },
      limit: 1,
    });

    const pickerTookNothing = Object.keys(result?.jobStatus ?? {}).length === 0;
    if (pickerTookNothing) {
      return { success: false, error: "already_running" };
    }
    return { success: true };
  }

  retry(handles: AuthorisedHandle[], scope?: RequestScope): Promise<RunResult[]> {
    return retryJobs(this.payload, this.config.workflowName, handles, scope);
  }

  reclaimStaleJobs(): Promise<number> {
    return reclaimStaleJobs(this.payload, this.config.workflowName, this.config.staleJobTimeoutMs);
  }

  private async clearPickerBlockers(id: string | number): Promise<void> {
    // security-allow local-api: clears the picker's own flags on a job this runner had already found among its own by handle
    await this.payload.update({
      collection: JOBS_COLLECTION,
      depth: 0,
      where: { id: { equals: id } },
      data: OPEN_JOB_FIELDS,
    });
  }

  private isStale(updatedAt: string): boolean {
    const parsed = Date.parse(updatedAt);
    if (Number.isNaN(parsed)) return true;
    return Date.now() - parsed > this.config.staleJobTimeoutMs;
  }

  private async findJobByHandle(handle: string): Promise<PayloadJob | undefined> {
    const [job] = await findOwnJobs(this.payload, this.config.workflowName, ofHandles([handle]));
    return job;
  }
}
