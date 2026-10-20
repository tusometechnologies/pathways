import type { Backend } from "./types.ts";

/**
 * Production builds always use the live database. The in-browser demo (fictional
 * data, no money) exists only in builds made with VITE_DEMO=1 — `npm run dev:demo`
 * or `npm run build:demo` — for development, training and automated tests. Vite
 * replaces VITE_DEMO at build time, so a production bundle contains no demo code.
 */
export const isDemo = import.meta.env.VITE_DEMO === "1";

export const loadBackend = async (): Promise<Backend> => {
  if (import.meta.env.VITE_DEMO === "1") return (await import("./demo.ts")).demoBackend;
  if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY)
    throw new Error("Site not configured: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are missing from the build.");
  return (await import("./live.ts")).liveBackend;
};
