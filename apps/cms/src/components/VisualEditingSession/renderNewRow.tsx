"use server";

import config from "@payload-config";
import { action } from "@focus-reactive/payload-plugin-guard";
import { headers } from "next/headers";

import { accessPolicy } from "@/access.policy";
import { renderContentBlock } from "@/blocks/contentBlockComponents";
import { getNewRow } from "@/dal";

const MAX_INPUT_BYTES = 4096;

export const renderNewRow = action({
  config,
  headers,
  name: "renderNewRow",
  kind: "panel",
  gate: accessPolicy.plugins["visual-editing"].editInline,
  maxInputBytes: MAX_INPUT_BYTES,
  input: (raw) => raw,
  handler: async ({ input }) => {
    const row = await getNewRow(input);
    return row && renderContentBlock(row, row.id);
  },
});
