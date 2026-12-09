import type { useRunCommands } from "./useRunCommands.js";

export type RunCommand = "start" | "rebuild" | "run-now" | "cancel" | "retry";

export type RunCommands = ReturnType<typeof useRunCommands>;
