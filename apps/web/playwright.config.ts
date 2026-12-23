import { defineConfig, devices } from "@playwright/test";

// Smoke tests against a running app: E2E_BASE_URL (CI: the Docker image), else the dev server.
// Two projects: the main suite in Chrome, and an iPhone sweep in WebKit (Safari's engine) that runs with IPHONE=1.
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // Several browsers share one server here, so an answer can take longer than the default 5 seconds.
  expect: { timeout: 12_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3005",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chrome",
      testIgnore: /iphone.*\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 860 },
        // Locally the installed Chrome is used; CI installs Playwright's Chromium.
        ...(process.env.CI ? {} : { channel: "chrome" }),
      },
    },
    { name: "iphone", testMatch: /iphone.*\.spec\.ts/, use: { browserName: "webkit" } },
  ],
});
