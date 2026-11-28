import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "client",
  plugins: [react()],
  // MapLibre finds its worker relative to its own file, so it must not be pre-bundled.
  optimizeDeps: { exclude: ["maplibre-gl"] },
  server: { host: true, proxy: { "/ws": { target: "ws://localhost:8787", ws: true } } },
  test: { root: "." },
} as Parameters<typeof defineConfig>[0]);
