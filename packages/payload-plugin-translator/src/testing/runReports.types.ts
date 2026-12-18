import type { RunRef, TaskEvent } from "../server/modules/task-runner/types";

export type ReportState = TaskEvent["state"];

export type Reported = { run: RunRef; event: TaskEvent };
