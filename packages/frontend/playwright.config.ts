import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end configuration.
 *
 * Playwright boots both servers itself: the Bun/Elysia API on 3000 and the Vite
 * dev server on 5173. The suite then drives a real browser against the running
 * stack. Requires a seeded database and `bunx playwright install chromium`.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  // The suite mutates one shared database, so run serially with a single worker.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "bun --env-file=../../.env src/index.ts",
      cwd: "../backend",
      url: "http://localhost:3000/health",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "bun run dev",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
