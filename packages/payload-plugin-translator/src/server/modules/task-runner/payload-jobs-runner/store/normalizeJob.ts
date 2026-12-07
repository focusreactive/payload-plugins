import { z } from "zod";

import type { Task, TaskStatus } from "../../types.js";
import type { JobLogEntry, PayloadJob } from "./types.js";
import { readCollectionRef } from "./readCollectionRef.js";
import { asRequester } from "../../../../shared/payload/RequestScope.shapes.js";

function getJobStatus(job: PayloadJob): TaskStatus {
  if (job.completedAt) return "completed";
  if (job.processing) return "running";
  if (job.hasError) return "failed";
  return "pending";
}

/** Payload keeps a job's error as whatever was thrown, so both of these are read out of `unknown`. */
const ErrorWithMessage = z.object({ message: z.string() });
const CancelledError = z.object({ cancelled: z.literal(true) });

function extractErrorMessage(error: unknown): string {
  return ErrorWithMessage.safeParse(error).data?.message ?? "Unknown error";
}

export function isCancelled(error: unknown): boolean {
  return CancelledError.safeParse(error).success;
}

export function normalizeJob(job: PayloadJob): Task {
  const { collectionSlug, collectionId } = readCollectionRef(job.input);

  return {
    id: String(job.id),
    status: getJobStatus(job),
    input: {
      collectionSlug,
      collectionId,
      sourceLng: job.input?.source_lng ?? "",
      targetLng: job.input?.target_lng ?? "",
      strategy: (job.input?.strategy as "overwrite" | "skip_existing") ?? "overwrite",
      publishOnTranslation: job.input?.publish_on_translation ?? false,
    },
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    completedAt: job.completedAt ?? undefined,
    error: job.error ? { message: extractErrorMessage(job.error) } : undefined,
    cancelled: isCancelled(job.error),
    requester: asRequester(job.input?.requester_id, job.input?.requester_collection),
  };
}

/**
 * Each locale's most recent log entry: Payload appends to `log` chronologically, so last-write-wins
 * leaves the latest attempt.
 */
export function latestLogByLocale(job: PayloadJob): Map<string, JobLogEntry> {
  const byLocale = new Map<string, JobLogEntry>();
  for (const entry of job.log ?? []) {
    const lng = entry?.input?.target_lng;
    if (typeof lng === "string") byLocale.set(lng, entry);
  }
  return byLocale;
}

/**
 * One {@link Task} per entry of the run's `target_lngs`; a job without a list expands to itself.
 *
 * A locale is `completed` only on its own succeeded log entry; every other locale takes the run's
 * status, because Payload appends a `failed` entry on every attempt and marks the job only once it
 * gives up (`queues/errors/handleTaskError.js`).
 */
export function normalizeJobLocales(job: PayloadJob): Task[] {
  const targets = job.input?.target_lngs;
  if (!Array.isArray(targets) || targets.length === 0) return [normalizeJob(job)];

  const base = normalizeJob(job);
  const latestByLocale = latestLogByLocale(job);

  return targets.map((targetLng) => {
    const entry = latestByLocale.get(targetLng);
    if (!entry) return { ...base, input: { ...base.input, targetLng } };
    const succeeded = entry.state === "succeeded";
    return {
      ...base,
      status: succeeded ? "completed" : base.status,
      completedAt: succeeded ? (entry.completedAt ?? undefined) : undefined,
      error: succeeded ? undefined : base.error,
      cancelled: succeeded ? false : base.cancelled,
      input: { ...base.input, targetLng },
    };
  });
}
