import type { PayloadRequest } from "payload";

import type {
  TranslationLifecycleCallbacks,
  TranslationTask,
  TranslatorAccess,
  TranslatorChannel,
  TranslatorGate,
} from "@focus-reactive/payload-plugin-translator";
import type { TranslationFailureCode } from "@focus-reactive/payload-plugin-translator/provider";

declare const isStaff: (req: PayloadRequest) => boolean;
declare const isEditor: (req: PayloadRequest) => Promise<boolean>;
declare const log: (message: string) => void;

function isPerson(channel: TranslatorChannel): boolean {
  return channel === "session";
}

function fromThePanel(holds: (req: PayloadRequest) => boolean): TranslatorGate {
  return ({ req, channel }) => isPerson(channel) && holds(req);
}

export const access: TranslatorAccess = { translate: fromThePanel(isStaff) };

export const documentAccess = {
  translateInBulk: async ({ req }: { req: PayloadRequest }) => isEditor(req),
  publish: fromThePanel(isStaff),
  manageJobs: () => false,
};

function describeTask(task: TranslationTask): string {
  const where = task.kind === "global" ? task.global : `${task.collection}/${task.id}`;
  return `${where} ${task.sourceLng}->${task.targetLng} ${task.handle ?? ""}`;
}

const worthAPage: ReadonlySet<string> = new Set<TranslationFailureCode>(["transport", "config"]);

function codeOf(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  return typeof error.code === "string" ? error.code : null;
}

function report(task: TranslationTask, error: unknown): void {
  const code = codeOf(error);
  if (code !== null && worthAPage.has(code)) log(`${describeTask(task)}: ${code}`);
}

export const lifecycle: TranslationLifecycleCallbacks = {
  onQueued: (task) => log(describeTask(task)),
  onCompleted: async (task) => log(describeTask(task)),
  onFailed: report,
  onAbandoned: (task) => log(describeTask(task)),
  onCancelled: (task) => log(describeTask(task)),
};
