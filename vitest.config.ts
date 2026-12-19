import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.join(import.meta.dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // The school runs on IST; tests build dates in local time, so pin the zone.
    env: { TZ: "Asia/Kolkata" },
  },
});
