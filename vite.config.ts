import { defineConfig } from "vite";
import { solidStart } from "@solidjs/start/config";
import { nitro } from "nitro/vite";
import glsl from "vite-plugin-glsl";
import Package from "./package.json" with { type: "json" };
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    tailwindcss(),
    glsl(),
    solidStart({ devOverlay: process.env.VITE_PORTFOLIO_CAPTURE !== "1", solid: { ssr: true } }),
    nitro(),
  ],
  // No `resolve.conditions` here. SolidStart and the Solid plugin set them for each environment; a list of our own
  // puts `development` on the production client, which then ships Solid's development build, and `browser` on the
  // dev client, where the dev toolbar's source-map reader then loads a UMD file that a browser cannot import.
  define: {
    "process.env.PROJECT_VERSION": JSON.stringify(Package.version),
  },
  nitro: {
    preset: "cloudflare_pages",
    cloudflare: {
      nodeCompat: true,
      deployConfig: false,
      pages: {
        // Exclude the complete static build directory from Pages Functions. This also
        // prevents stale or missing bundle hashes from falling through to SSR and
        // caching HTML at a JavaScript URL.
        // https://developers.cloudflare.com/pages/functions/routing/
        routes: { exclude: ["/_build/*"] },
      },
    },
  },
});
