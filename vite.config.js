import { defineConfig } from "vite";

export default defineConfig({
  root: "client",
  envDir: "../",
  envPrefix: "VITE_",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
  server: {
    host: true,
    allowedHosts: "all",
    hmr: {
      clientPort: 443,
    },
  },
});
