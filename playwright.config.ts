import { defineConfig, devices } from "@playwright/test";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL doit désigner une base dédiée dont le nom se termine par _test.");
}

const baseURL = "http://127.0.0.1:3218";
const brevoStub = "http://127.0.0.1:3220";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined,
    baseURL,
  },
  webServer: [
    { command: "node tests/brevo-stub.mjs", url: brevoStub + "/health" },
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3218",
      url: baseURL,
      env: {
        DATABASE_URL: databaseUrl, APP_ORIGIN: baseURL, NEXT_TELEMETRY_DISABLED: "1",
        BREVO_API_URL: brevoStub, BREVO_API_KEY: "cle-brevo-de-test", BREVO_SENDER_EMAIL: "chasse@example.test",
      },
    },
  ],
});
