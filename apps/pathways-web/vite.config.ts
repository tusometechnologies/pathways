import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { target: "es2019", cssCodeSplit: true, sourcemap: false },
  server: { port: 5180 },
});
