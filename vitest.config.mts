import { defineConfig } from "vitest/config";

process.env.JWT_SECRET =
  "vitest-only-secret-do-not-use-in-production-0123456789";

export default defineConfig({
  envDir: false,
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
