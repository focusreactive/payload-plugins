"use client";

import { ReasonedButton } from "../../../shared/ui/ReasonedButton/index.js";
import { TranslateButton } from "../../../shared/ui/TranslateButton/index.js";
import type { RunCommand, RunCommands } from "./RunCommands.types.js";

const PENDING_WORD: Readonly<Record<RunCommand, string>> = {
  start: "Starting…",
  rebuild: "Rebuilding…",
  "run-now": "Running…",
  cancel: "Cancelling…",
  retry: "Retrying…",
};

const WAITING = "Waiting for the server’s answer.";

type RunButtonProps = {
  command: RunCommand;
  pending: RunCommands["pending"];
  text: string;
  name: string | undefined;
  reason?: string | null;
  note?: string;
  primary?: boolean;
  onPress: () => void;
};

function reasonOf(pending: RunCommands["pending"], command: RunCommand, reason: string | null) {
  if (pending === null) return reason;
  return pending === command ? null : WAITING;
}

export function RunButton({
  command,
  pending,
  text,
  name,
  reason = null,
  note,
  primary = false,
  onPress,
}: RunButtonProps) {
  const pressed = pending === command;
  const shared = {
    $variant: primary ? "filled" : "outlined-light",
    reason: reasonOf(pending, command, reason),
    ...(note !== undefined && { note }),
    busy: pressed,
    "aria-label": pressed ? undefined : name,
    onClick: onPress,
    children: pressed ? PENDING_WORD[command] : text,
  } as const;
  if (command === "start") return <TranslateButton size="md" {...shared} />;
  return <ReasonedButton {...shared} />;
}
