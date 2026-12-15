"use client";

import { useRowLabel } from "@payloadcms/ui";
import { SaveAsPresetCore } from "./BlockLabelWithPresets/SaveAsPresetCore";
import type { PresetBlockData } from "./BlockLabelWithPresets/types";

export function PresetActionsButton() {
  const { data, rowNumber } = useRowLabel<PresetBlockData>();
  return <SaveAsPresetCore presetBlockData={data as PresetBlockData} rowIndex={rowNumber ?? 0} />;
}
