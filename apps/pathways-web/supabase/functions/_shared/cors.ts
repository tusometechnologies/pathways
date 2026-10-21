// Which browser origins may call the Edge Functions. Pure: unit-tested in Node.
// PATHWAYS_ALLOWED_ORIGIN is a comma-separated list, e.g.
//   "https://pathways.tusome.ac.tz,https://pathways-blue-ten.vercel.app"
// Unset or "*" allows any origin (local development).

export const parseOrigins = (value: string | undefined | null): string[] | "*" => {
  const list = (value ?? "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
  return !list.length || list.includes("*") ? "*" : list;
};

/** The value for Access-Control-Allow-Origin, or null when the origin is not allowed. */
export const allowOrigin = (origin: string | null, allowed: string[] | "*"): string | null => {
  if (allowed === "*") return "*";
  if (!origin) return null;
  return allowed.includes(origin.replace(/\/+$/, "")) ? origin : null;
};

export const corsHeaders = (origin: string | null, allowed: string[] | "*"): Record<string, string> => {
  const o = allowOrigin(origin, allowed);
  return {
    ...(o ? { "Access-Control-Allow-Origin": o } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
};
