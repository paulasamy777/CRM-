import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next.js provides it in the app. Outside of Next.js it only throws.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    // Component tests ask for a browser with `// @vitest-environment jsdom` on their first line.
    environment: "node",
    // The backend tests share one database, so test files run one after the other when there is one.
    fileParallelism: !process.env.TEST_DATABASE_URL,
    include: ["src/**/*.test.{ts,tsx}"],
    env: { NEXT_PUBLIC_USE_MOCK: "true", TZ: "America/New_York" },
  },
});
