import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "jsdom", include: ["tests/**/*.test.ts"] },
  resolve: { alias: { "psyflow-web": "../psyflow-web/src/index.ts" } }
});
