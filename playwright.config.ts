import { defineConfig } from "@playwright/test";

const port = Number(process.env.HEXIA_E2E_PORT ?? 8787);
const baseURL = "http://127.0.0.1:" + port;
const preview = process.env.HEXIA_E2E_PREVIEW === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: {
    command: "node ./scripts/run-wrangler.mjs dev --local --ip 127.0.0.1 --port " + port + (preview ? " --var APP_ENV:preview" : ""),
    cwd: "./apps/worker",
    url: baseURL + "/api/health",
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 60_000,
  },
});
