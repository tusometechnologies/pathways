// Provider callback. Deploy with --no-verify-jwt: it is authenticated by the
// provider's signature. complete_payment() is idempotent, so retries are safe.
import { json, serviceClient } from "../_shared/http.ts";
import { sandboxProvider } from "../_shared/payments.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const body = await req.text();
  const headers = Object.fromEntries(req.headers);
  const name = Deno.env.get("PAYMENTS_PROVIDER") ?? "sandbox";
  // [TO FILL] parse the contracted provider's callback here.
  const provider = name === "sandbox" ? sandboxProvider(Deno.env.get("PAYMENTS_SANDBOX_SECRET") ?? "", async () => {}) : null;
  if (!provider) return json(500, { error: "Provider not configured" });
  let r;
  try {
    r = await provider.parseCallback(body, headers);
  } catch {
    return json(401, { error: "Invalid callback" });
  }
  const { error } = await serviceClient().rpc("complete_payment", { pid: r.paymentId, new_status: r.status, ref: r.providerRef, reason: r.reason ?? null });
  if (error) return json(500, { error: error.message });
  return json(200, { ok: true });
});
