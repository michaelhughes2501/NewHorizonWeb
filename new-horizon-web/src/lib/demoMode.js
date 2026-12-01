import { BACKEND_READY } from "../services/database-service.js";

// The one switch for sample data. Demo mode runs only when Neon Auth is not
// configured AND the build is `npm run dev` or has VITE_DEMO_MODE=true.
// A production build without Neon Auth shows a setup screen instead, and
// live members never see sample people, jobs, posts, alerts or counts.
export const DEMO_MODE =
  !BACKEND_READY &&
  (import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true");
