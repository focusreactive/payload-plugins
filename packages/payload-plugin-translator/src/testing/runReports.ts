import type { AuthorisedHandle, AuthorisedWork } from "../server/shared/access/authorised.js";
import type { EnqueueAssignment, RunRef, TaskEvent } from "../server/modules/task-runner/types.js";
import { documentKeyText } from "../core/domain/document-address/index.js";
import type { ReportState, Reported } from "./runReports.types.js";
import { asHandle } from "./runnerWork.js";

type Addressed = AuthorisedWork | EnqueueAssignment;

export const addressOf = (target: Addressed): string => {
  const work = "work" in target ? target.work : target;
  return `${documentKeyText(work.document)}/${work.targetLng}`;
};

export const runKey = (run: RunRef): string => `${run.handle}@${run.targetLng}`;

export const refOf = (assignment: EnqueueAssignment): RunRef => ({
  handle: assignment.handle,
  targetLng: assignment.work.targetLng,
});

export const isTerminal = (event: TaskEvent): boolean => event.state !== "queued";

export const cancelledAndStillDelivered = (states: ReportState[]): boolean =>
  states.length === 2 && states.includes("cancelled") && states.includes("delivered");

export const settle = async (promise: Promise<unknown>): Promise<"resolved" | "rejected"> => {
  try {
    await promise;
    return "resolved";
  } catch {
    return "rejected";
  }
};

export const handlesOf = (answer: EnqueueAssignment[]): AuthorisedHandle[] =>
  [...new Set(answer.map((assignment) => assignment.handle))].map(asHandle);

export const terminalsPerAssignment = (reported: Reported[]): Array<[string, ReportState[]]> => {
  const collected = new Map<string, ReportState[]>();
  for (const { run, event } of reported) {
    if (!isTerminal(event)) continue;
    const key = runKey(run);
    collected.set(key, [...(collected.get(key) ?? []), event.state]);
  }
  return [...collected];
};
