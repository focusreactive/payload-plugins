import { defineConfig } from "vitest/config";

const DOM_SPECS = "tests/**/*.dom.spec.ts";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          environment: "node",
          include: ["tests/**/*.spec.ts"],
          exclude: [DOM_SPECS],
        },
      },
      {
        test: {
          name: "dom",
          environment: "jsdom",
          include: [DOM_SPECS],
        },
      },
    ],
  },
});
