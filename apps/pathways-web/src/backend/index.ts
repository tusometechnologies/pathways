import type { Backend } from "./types.ts";

/** Live when Supabase is configured, otherwise the in-browser demo. Loaded lazily so each mode ships only its own code. */
export const isLive = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY;

export const loadBackend = async (): Promise<Backend> =>
  isLive ? (await import("./live.ts")).liveBackend : (await import("./demo.ts")).demoBackend;
