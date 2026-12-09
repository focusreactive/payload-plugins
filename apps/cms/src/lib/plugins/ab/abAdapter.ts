import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";
import { vercelEdgeAdapter } from "@focus-reactive/payload-plugin-ab/adapters/vercel-edge";

import { getServerSideURL } from "../../utils/getURL";
import type { ABVariantData } from "./types";

// The CMS writes the manifest and the site's proxy reads it on every request.
// With Edge Config the proxy never calls the CMS; without it, it reads the global of the CMS over REST.
export const abAdapter = process.env.EDGE_CONFIG
  ? vercelEdgeAdapter<ABVariantData>({
      configID: process.env.EDGE_CONFIG_ID ?? "",
      configURL: process.env.EDGE_CONFIG,
      teamID: process.env.VERCEL_TEAM_ID,
      vercelRestAPIAccessToken: process.env.VERCEL_REST_API_ACCESS_TOKEN ?? "",
    })
  : payloadGlobalAdapter<ABVariantData>({
      serverURL: process.env.CMS_SERVER_URL || getServerSideURL(),
    });
