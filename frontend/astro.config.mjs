import { defineConfig } from "astro/config";

export default defineConfig({
  vite: {
    build: {
      assetsInlineLimit: 0,
    },
    server: {
      proxy: {
        "/api": "http://localhost:8000",
      },
    },
  },
});
