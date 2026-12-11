"use client";

import InfoPopover from "../../../shared/ui/InfoPopover/index.js";

const RULES =
  "A run translates only what changed since the last translation. Fields you leave unticked keep their translation.";

export function RunRules() {
  return <InfoPopover label="How a run works" side="bottom" content={RULES} />;
}
