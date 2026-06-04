import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Proxy /api to the backend so the frontend can call it without CORS hassle.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
  test: {
    environment: "node", // pure helpers only — no DOM needed
  },
});
