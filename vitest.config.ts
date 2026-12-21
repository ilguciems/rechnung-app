import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    exclude: ["tests/e2e/**", "**/node_modules/**", "**/dist/**"],
    environment: "jsdom",
    globals: true,
    setupFiles: "./vitest.setup.ts",
    // DOM suites here take 2-4s each; the 5s default times out under load.
    testTimeout: 15_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      exclude: ["node_modules/", "next.config.*", "dist/"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./"),
    },
  },
});
