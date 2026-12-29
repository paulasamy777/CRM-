import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/**
 * The app in a browser, on the real API and a real database. It needs an empty database:
 *   NEXT_PUBLIC_USE_MOCK=false npm run build
 *   DATABASE_URL=... DEMO_PASSWORD=a-demo-password FILE_SECRET=<32 characters> npm run test:live
 */
export default defineConfig({
  ...base,
  testDir: "./e2e-live",
  // The tests share one database.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100/sign-in", timeout: 60_000 },
  use: { ...base.use, baseURL: "http://localhost:3100" },
});
