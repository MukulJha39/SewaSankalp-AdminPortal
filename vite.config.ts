import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port 3001 is already in the API's default CORS_ORIGINS.
export default defineConfig({
  plugins: [react()],
  server: { port: 3001, strictPort: true },
  preview: { port: 3001 },
});
