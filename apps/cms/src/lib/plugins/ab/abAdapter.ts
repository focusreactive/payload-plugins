import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

import { getServerSideURL } from "../../utils/getURL";
import type { ABVariantData } from "./types";

export const abAdapter = payloadGlobalAdapter<ABVariantData>({
  serverURL: getServerSideURL(),
});
