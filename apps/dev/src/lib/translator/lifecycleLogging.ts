import type {
  TranslationLifecycleCallbacks,
  TranslationTask,
} from "@focus-reactive/payload-plugin-translator";

const whereOf = (task: TranslationTask): string => {
  if (task.kind === "global") return task.global;
  return `${task.collection}#${task.id}`;
};

export const loggingLifecycle: TranslationLifecycleCallbacks = {
  onQueued: (task) =>
    console.info(`[lifecycle] queued    ${whereOf(task)} ${task.sourceLng}→${task.targetLng}`),
  onCompleted: (task) =>
    console.info(`[lifecycle] completed ${whereOf(task)} ${task.sourceLng}→${task.targetLng}`),
  onFailed: (task, error) =>
    console.error(
      `[lifecycle] failed    ${whereOf(task)}:`,
      error instanceof Error ? error.message : error
    ),
  onAbandoned: (task) =>
    console.warn(`[lifecycle] abandoned ${whereOf(task)} ${task.sourceLng}→${task.targetLng}`),
};
