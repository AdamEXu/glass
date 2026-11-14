import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Pre-bundling moves the package's modules away from their `new URL("./x.worker.js", import.meta.url)` workers.
export default defineConfig({ base: "./", plugins: [react()], optimizeDeps: { exclude: ["@adamexu/glass"] } });
