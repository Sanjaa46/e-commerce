import { defineConfig, devices } from "@playwright/test";

/*
 * e2e runs against the production build (`pnpm build` first): the standalone
 * server on port 3200 with a fresh database, the local widget stub and a known
 * lab passcode (scripts/e2e-server.mjs).
 */
const PORT = Number(process.env.E2E_PORT ?? 3200);
export const LAB_PASSCODE = process.env.E2E_LAB_PASSCODE ?? "tal-lab-e2e";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    locale: "mn-MN",
    timezoneId: "Asia/Ulaanbaatar",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { E2E_PORT: String(PORT), E2E_LAB_PASSCODE: LAB_PASSCODE },
  },
});
