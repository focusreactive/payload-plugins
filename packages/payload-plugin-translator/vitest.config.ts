import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    server: {
      deps: { inline: [/@payloadcms\/ui\/dist\/providers\/(Selection|Auth|ListQuery|Locale)\//u] },
    },
  },
});
