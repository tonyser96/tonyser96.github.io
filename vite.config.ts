import { defineConfig } from "vite";
import { resolve } from "node:path";

// Served from the root of tonyser96.github.io, so the base path is "/".
// Two pages: the homepage (/) and the map app (/surfshark/).
export default defineConfig({
  base: "/",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        home: resolve(__dirname, "index.html"),
        surfshark: resolve(__dirname, "surfshark/index.html"),
      },
    },
  },
});
