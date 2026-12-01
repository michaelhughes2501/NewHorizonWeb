import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Vercel sets VERCEL=1 on every build. Expose it to the browser as
// VITE_VERCEL_ENV (unless Vercel already did) so main.jsx renders Vercel
// Analytics only where /_vercel/insights exists.
if (process.env.VERCEL && !process.env.VITE_VERCEL_ENV) {
  process.env.VITE_VERCEL_ENV = process.env.VERCEL_ENV || "production";
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
    open: false,
    // `npm run dev:api` serves the Express API on port 3000.
    proxy: { "/api": { target: "http://localhost:3000", changeOrigin: false } },
  },
  preview: {
    port: 4173,
    host: true,
  },
});
