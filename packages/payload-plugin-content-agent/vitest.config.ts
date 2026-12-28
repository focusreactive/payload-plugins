import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";

// The Payload MCP plugin builds its tool schemas with the JavaScript API of TypeScript, which
// TypeScript 7 does not have. API Extractor brings a version that has it.
const typescriptWithApi = createRequire(
  createRequire(import.meta.url).resolve("@microsoft/api-extractor/package.json")
).resolve("typescript");

export default defineConfig({
  resolve: { alias: { typescript: typescriptWithApi } },
  test: {
    globals: true,
    include: ["tests/**/*.test.ts"],
    server: { deps: { inline: [/@payloadcms\/plugin-mcp/u] } },
  },
});
