// Small helpers shared by the Edge Functions (Deno).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.117.3";

import { corsHeaders, parseOrigins } from "./cors.ts";

const ALLOWED = parseOrigins(Deno.env.get("PATHWAYS_ALLOWED_ORIGIN"));

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * Deno.serve with CORS for the browser-facing functions: answers preflight
 * requests and adds the allowed origin (from PATHWAYS_ALLOWED_ORIGIN) to every
 * response, so the app can be served from more than one address.
 */
export const serve = (handler: (req: Request) => Response | Promise<Response>) =>
  Deno.serve(async (req) => {
    const headers = corsHeaders(req.headers.get("Origin"), ALLOWED);
    if (req.method === "OPTIONS") return new Response("ok", { headers });
    const res = await handler(req);
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  });

/** Client acting as the caller: every read is checked by row-level security. */
export const userClient = (req: Request): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });

/** Service client: bypasses row-level security. Use only after an access check. */
export const serviceClient = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

