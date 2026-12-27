import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Vercel sets VERCEL=1 on every build. Expose it to the browser as
// VITE_VERCEL_ENV (unless Vercel already did) so main.jsx renders Vercel
// Analytics only where /_vercel/insights exists.
// A prefixed Vercel-Neon integration injects NHWEB_VITE_NEON_AUTH_URL instead
// of the plain name the client reads; bridge it at build time.
if (!process.env.VITE_NEON_AUTH_URL && process.env.NHWEB_VITE_NEON_AUTH_URL) {
  process.env.VITE_NEON_AUTH_URL = process.env.NHWEB_VITE_NEON_AUTH_URL;
}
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
