import path from "node:path";
import { fileURLToPath } from "node:url";
import { withPayload } from "@payloadcms/next/withPayload";

const LAB = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The lab has its own node_modules. Without a root Next takes the one of the bun workspace.
  outputFileTracingRoot: LAB,
  turbopack: { root: LAB },
  serverExternalPackages: ["@ai-sdk/openai", "@ai-sdk/anthropic", "@ai-sdk/mcp"],
};

export default withPayload(nextConfig);
