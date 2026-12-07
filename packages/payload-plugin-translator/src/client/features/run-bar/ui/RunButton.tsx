"use client";

import { ReasonedButton } from "../../../shared/ui/ReasonedButton/index.js";
import type { RunCommand, RunCommands } from "./RunCommands.types.js";

const PENDING_WORD: Readonly<Record<RunCommand, string>> = {
  start: "Starting…",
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
  primary?: boolean;
  onPress: () => void;
};

export function RunButton({
  command,
  pending,
  text,
  name,
  reason = null,
  primary = false,
  onPress,
}: RunButtonProps) {
  const pressed = pending === command;
  return (
    <ReasonedButton
      $variant={primary ? "filled" : "outlined-light"}
      reason={pending === null ? reason : WAITING}
      aria-busy={pressed}
      aria-label={pressed ? undefined : name}
      onClick={onPress}
    >
      {pressed ? PENDING_WORD[command] : text}
    </ReasonedButton>
  );
}
