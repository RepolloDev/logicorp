// @ts-check
import node from "@astrojs/node";
import solidJs from "@astrojs/solid-js";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [solidJs()],
  vite: {
    build: {
      // Recomendado por BeerCSS para evitar inlining excesivo de fuentes en CSS
      assetsInlineLimit: 0,
    },
    server: {
      proxy: {
        "/api": "http://localhost:8000",
        "/media": "http://localhost:8000",
      },
    },
  },
});
