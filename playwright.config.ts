import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 45_000,
  workers: 1,
  use: {
    browserName: "chromium",
    channel: process.platform === "darwin" ? "chrome" : "chromium",
    baseURL: "http://127.0.0.1:5174",
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command:
        "pnpm --filter @kinezi/web exec vite --bypass-lock --host 127.0.0.1 --port 5174 --strictPort",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: "pnpm dev:table",
      env: { KINEZI_DEV_PORT: "5191" },
      url: "http://127.0.0.1:5191",
      reuseExistingServer: false,
      timeout: 60000,
    },
  ],
});
