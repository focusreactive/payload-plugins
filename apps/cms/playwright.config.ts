import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

const port = Number(process.env.E2E_PORT ?? 3333);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  expect: { timeout: 30_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chromium" },
    },
  ],
  webServer: {
    command: `bun run dev --port=${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    url: `${baseURL}/admin/login`,
  },
});
