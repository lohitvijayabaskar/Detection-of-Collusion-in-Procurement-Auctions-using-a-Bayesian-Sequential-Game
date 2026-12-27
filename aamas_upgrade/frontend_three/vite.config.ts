import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_STATIC === "1" ? "./" : "/", // the hosted build lives under /<repository>/, so its paths are relative
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:8000" } },
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], globals: false, css: { include: [/styles.css/] } },
});
