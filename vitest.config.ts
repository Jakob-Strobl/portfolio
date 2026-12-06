import { defineConfig } from "vitest/config";
import glsl from "vite-plugin-glsl";
import solid from "vite-plugin-solid";
import Package from "./package.json" with { type: "json" };

export default defineConfig({
  plugins: [solid(), glsl()],
  define: {
    "process.env.PROJECT_VERSION": JSON.stringify(Package.version),
  },
  resolve: {
    conditions: ["default"],
    alias: {
      "~/": new URL("./src/", import.meta.url).pathname,
    },
  },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./tests/setup/browser-storage.ts"],
    // The deploy job builds with this flag set, and runs the tests in the same step. No test sends a game record.
    env: { VITE_PUBLIC_ROUNDUP_RUNS: "" },
    server: {
      deps: {
        inline: [/@solidjs/],
      },
    },
  },
});
