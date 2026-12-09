import { GuardError } from "@focus-reactive/payload-plugin-guard";

import type { Refusal } from "../server/fieldEdit/draftField.js";
import type { SaveRefusal } from "../shared/fieldEdit.js";

const REFUSED: Record<SaveRefusal, string> = {
  changed: "The field changed since you read it. Read it again and retry.",
  failed: "The edit failed. Try again later.",
  locked: "Another editor has locked this document.",
  "no-drafts": "This collection or global has no drafts, so edits cannot be saved as a draft.",
  "not-editable": "This document or field cannot be edited with your rights, or it does not exist.",
  "signed-out": "Sign in first.",
  unreadable:
    "The request is not valid. Check the arguments, and pass locale if the project has several.",
};

export const settled = <Answer extends object>(outcome: Answer | Refusal): Answer => {
  if ("reason" in outcome) {
    throw new GuardError(outcome.status, REFUSED[outcome.reason]);
  }
  return outcome;
};
