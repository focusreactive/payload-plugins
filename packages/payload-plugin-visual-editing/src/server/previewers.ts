import type { Gate } from "@focus-reactive/payload-plugin-guard";
import type { Payload, TypedUser } from "payload";

import { principalOf } from "@focus-reactive/payload-plugin-guard";
import { createLocalReq } from "payload";

import { PACKAGE_NAME } from "../shared/packageName.js";

type CustomConfig = Record<string, unknown> | undefined;

const PREVIEW_GATE_KEY = `${PACKAGE_NAME}/previewGate`;

export const withPreviewGate = (custom: CustomConfig, preview: Gate) => ({
  ...custom,
  [PREVIEW_GATE_KEY]: preview,
});

export const mayPreview = async (payload: Payload, user: TypedUser | null): Promise<boolean> => {
  const preview = payload.config.custom?.[PREVIEW_GATE_KEY] as Gate | undefined;
  if (!user || typeof preview !== "function") return false;
  const req = await createLocalReq({ user }, payload);
  return (await principalOf(req)).kind === "panel" && (await preview({ req })) === true;
};
