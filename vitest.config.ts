import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@catan/geometry": path.resolve(import.meta.dirname, "packages/geometry/src/index.ts"),
      "@catan/protocol": path.resolve(import.meta.dirname, "packages/protocol/src/index.ts"),
      "@catan/engine": path.resolve(import.meta.dirname, "packages/engine/src/index.ts"),
    },
  },
  test: {
    include: [
      "packages/*/src/**/*.test.ts",
      "apps/*/src/**/*.test.ts",
    ],
    environment: "node",
    passWithNoTests: false,
  },
});
