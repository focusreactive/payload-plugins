// `requiredToPublish`: every publish of a document a required workflow covers needs a run of it
// that completed in one of the approving stages it names, that no publish has used yet, and that
// approved the document as it still is; the publish uses it. A run that ended in another terminal
// stage counts as none. The verdict is computed here once, for the hook that enforces it and for
// the state the drawer and agents read.

import { APIError, type PayloadRequest } from "payload";

import { approvingStages } from "../define.js";
import { findStage, recordBypass, recordPublish } from "../engine/engine.js";
import { isWorkflowError } from "../engine/errors.js";
import type { WorkflowDefinition } from "../types.js";
import { RUNS, systemOf } from "./guarded.js";
import { settingsOf, titleIn, userRefOf, writerOf } from "./operations.js";
import {
  latestVersionOf,
  mutateRun,
  subjectWhere,
  type ApprovedVersion,
  type InstanceDoc,
  type Subject,
} from "./store.js";

/** The workflows required before publishing a document of `collection`. */
export const requiredWorkflows = (req: PayloadRequest, collection: string): WorkflowDefinition[] =>
  settingsOf(req.payload).workflows.filter(
    (def) => approvingStages(def).length > 0 && def.collections.includes(collection)
  );

/** One required workflow, its latest run on the document, and why a publish is refused, if it is. */
export interface PublishCheck {
  workflow: WorkflowDefinition;
  run?: InstanceDoc;
  /** The refusal, in words; none when the latest run completed in an approving stage, unused. */
  refusal?: string;
}

const sameVersion = (a: ApprovedVersion | null | undefined, b: ApprovedVersion | null) =>
  Boolean(a && b && a.version === b.version && a.updatedAt === b.updatedAt);

/**
 * Why a publish is refused given the workflow's latest run on the document and the document's
 * latest version now; none: allowed.
 */
const refusalOf = (
  req: PayloadRequest,
  workflow: WorkflowDefinition,
  run: InstanceDoc | undefined,
  latest: ApprovedVersion | null
): string | undefined => {
  const title = titleIn(req, workflow.title, workflow.name);
  if (run?.status === "active") {
    return `Publishing requires a completed ${title}; it is in progress.`;
  }
  if (run?.status !== "completed") {
    // None yet, or the last one was stopped.
    return `Publishing requires a completed ${title}. Start it from the Workflow button.`;
  }
  if (!approvingStages(workflow).includes(run.stage)) {
    // Completed, but in an ending that does not approve (e.g. rejected): like a stopped one.
    const stage = findStage(workflow, run.stage);
    const ended = titleIn(req, stage?.title, run.stage);
    return `The ${title} ended without approval (${ended}). Publishing requires a new ${title}; start it from the Workflow button.`;
  }
  if (run.publishedAt) {
    return `This version was approved and published; changes need a new ${title}.`;
  }
  if (!sameVersion(run.approved, latest)) {
    return `The document changed after the ${title} approved it; publishing it needs a new ${title}.`;
  }
  return undefined;
};

/** A value as a comparison of content sees it: empty is one value, ids and dates are text. */
const normalized = (value: unknown): unknown => {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? null : value.map(normalized);
  }
  if (typeof value === "object") {
    const entries = Object.entries(value)
      .map(([key, entry]) => [key, normalized(entry)] as const)
      .filter(([, entry]) => entry !== null)
      .sort(([a], [b]) => a.localeCompare(b));
    return entries.length === 0 ? null : Object.fromEntries(entries);
  }
  return value;
};

const NOT_CONTENT = new Set(["id", "_status", "createdAt", "updatedAt", "deletedAt"]);

/**
 * Whether a publish's data changes the document it publishes (`base`: the latest draft, which an
 * approval matched): an approval covers what was approved, not what a publish sends with it.
 */
export const changesContent = (data: Record<string, unknown>, base: Record<string, unknown>) =>
  Object.keys(data)
    .filter((key) => !NOT_CONTENT.has(key))
    .some((key) => JSON.stringify(normalized(data[key])) !== JSON.stringify(normalized(base[key])));

/** A publish that would put content the approving run did not see live. */
export const changedSinceApproval = (req: PayloadRequest, workflow: WorkflowDefinition) => {
  const title = titleIn(req, workflow.title, workflow.name);
  return `The document changed after the ${title} approved it; publishing it needs a new ${title}.`;
};

/** A refused publish, as the save's error (the admin shows its message). */
export const refusedPublish = (message: string | undefined): APIError =>
  new APIError(message ?? "Publishing is not allowed.", 403, null, true);

/**
 * Each required workflow's latest run on the document (one indexed read each, full access) and
 * whether it lets a publish through: completed in an approving stage, unused, and approving the
 * document's latest version. A document not created yet (`id` undefined) has no runs.
 */
export const publishChecks = async (
  req: PayloadRequest,
  collection: string,
  id: string | number | undefined
): Promise<PublishCheck[]> => {
  const checks: PublishCheck[] = [];
  const subject: Subject | undefined =
    id === undefined ? undefined : { collection, id: String(id) };
  let latest: ApprovedVersion | null | undefined;
  for (const workflow of requiredWorkflows(req, collection)) {
    let run: InstanceDoc | undefined;
    if (subject) {
      const found = await systemOf(req, "find the run a publish depends on").find({
        collection: RUNS,
        where: { and: [subjectWhere(subject, false), { workflow: { equals: workflow.name } }] },
        sort: "-createdAt",
        limit: 1,
        pagination: false,
        depth: 0,
      });
      run = found.docs[0] as unknown as InstanceDoc | undefined;
      latest ??= run?.approved ? await latestVersionOf(req, subject) : undefined;
    }
    const refusal = refusalOf(req, workflow, run, latest ?? null);
    checks.push({ workflow, ...(run ? { run } : {}), ...(refusal ? { refusal } : {}) });
  }
  return checks;
};

/**
 * A publish goes through: marks each required workflow's completed, unused run as used
 * (`publishedAt`, and a `published` event), in the save's transaction (`mutateRun`, tracked). With
 * the bypass flag, the runs that would have refused it record `guard-bypassed` instead. A run that
 * another publish used in the meantime refuses this one: the error says so.
 */
export const usePublish = async (
  req: PayloadRequest,
  checks: PublishCheck[],
  bypassed: boolean
): Promise<void> => {
  const now = new Date();
  const actor = await writerOf(req);
  const by = userRefOf(req.payload, req.user);
  const env = { doc: null, now, cause: { kind: "save" as const, ...(by ? { by } : {}) } };
  for (const check of checks) {
    const { run, workflow } = check;
    if (!run) {
      continue;
    }
    if (check.refusal) {
      // Only with the bypass flag: the trace of what it let through.
      await mutateRun(req, workflow, run, (state) =>
        recordBypass(state, { operation: "publish", guards: ["requiredToPublish"], actor }, env)
      );
      continue;
    }
    try {
      await mutateRun(req, workflow, run, (state) => recordPublish(state, { actor }, env));
    } catch (error) {
      if (bypassed || !isWorkflowError(error) || error.code !== "instance-not-active") {
        throw error;
      }
      // Another publish used it first.
      throw refusedPublish(refusalOf(req, workflow, { ...run, publishedAt: "used" }, null));
    }
  }
};
