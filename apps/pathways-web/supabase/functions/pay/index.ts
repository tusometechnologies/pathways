// POST { requestId, method, msisdn, reference? } → starts a TZS file-opening payment.
// Mode (settings 'payments'): "manual" until an aggregator is contracted — the
// student has already paid TUSOME's mobile-money number and gives the
// transaction reference; Finance confirms it. "provider" uses PAYMENTS_PROVIDER.
// The database refuses the payment row if consents (or guardian consent for
// an under-18 student) are missing, whatever this function does.
import { normalizePhone } from "../_shared/core.ts";
import { json, preflight, serviceClient, userClient } from "../_shared/http.ts";
import { PAY_METHODS, sandboxProvider, type PaymentProvider, type PayMethod } from "../_shared/payments.ts";

const providerFor = (callbackUrl: string): PaymentProvider => {
  const name = Deno.env.get("PAYMENTS_PROVIDER") ?? "none";
  if (name === "sandbox") {
    const secret = Deno.env.get("PAYMENTS_SANDBOX_SECRET") ?? "";
    return sandboxProvider(secret, async (body, signature) => {
      await fetch(callbackUrl, { method: "POST", headers: { "Content-Type": "application/json", "x-sandbox-signature": signature }, body });
    });
  }
  // [TO FILL] Add the contracted aggregator here (Selcom, AzamPay, Pesapal or DPO).
  // "none" (the default) and anything unknown refuse to take payments.
  throw new Error(`Payment provider "${name}" is not configured`);
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const body = await req.json().catch(() => ({}));
  const { requestId, method, msisdn } = body;
  if (!requestId || !PAY_METHODS.includes(method)) return json(400, { error: "requestId and a valid method are required" });
  const phone = method === "card" ? null : normalizePhone(String(msisdn ?? ""));
  if (method !== "card" && !phone) return json(400, { error: "invalid_phone" });

  // Access check as the caller: only the student who owns the request may pay.
  const user = userClient(req);
  const { data: me } = await user.auth.getUser();
  const { data: request } = await user.from("requests").select("id, user_id").eq("id", requestId).maybeSingle();
  if (!request || request.user_id !== me.user?.id) return json(403, { error: "Not allowed" });

  const svc = serviceClient();
  const { data: blockers } = await svc.rpc("payment_blockers", { rid: requestId });
  if (blockers?.length) return json(409, { error: "blocked", blockers });

  // One pending payment at a time: a second tap reuses it within 2 minutes.
  const { data: recent } = await svc.from("payments").select("id, status, created_at").eq("request_id", requestId)
    .eq("status", "pending").gte("created_at", new Date(Date.now() - 120_000).toISOString()).limit(1);
  if (recent?.length) return json(200, { paymentId: recent[0].id, status: "pending" });

  const { data: fee } = await svc.from("settings").select("value").eq("key", "fee").maybeSingle();
  const amount = Number(fee?.value?.amount ?? 50000);
  const { data: mode } = await svc.from("settings").select("value").eq("key", "payments").maybeSingle();

  if ((mode?.value?.mode ?? "manual") === "manual") {
    const reference = String(body.reference ?? "").trim().toUpperCase();
    if (method === "card") return json(400, { error: "card_not_available" });
    if (!/^[A-Z0-9]{6,30}$/.test(reference)) return json(400, { error: "invalid_reference" });
    // One reference waiting for Finance at a time.
    const { data: waiting } = await svc.from("payments").select("id").eq("request_id", requestId).eq("provider", "manual").eq("status", "pending").limit(1);
    if (waiting?.length) return json(200, { paymentId: waiting[0].id, status: "pending", manual: true });
    const { data: payment, error } = await svc.from("payments")
      .insert({ request_id: requestId, amount, currency: "TZS", method, msisdn: phone, provider: "manual", provider_ref: reference })
      .select("id").single();
    if (error) return json(409, { error: error.code === "23505" ? "reference_used" : "blocked", detail: error.message });
    return json(200, { paymentId: payment.id, status: "pending", manual: true });
  }

  const provider = providerFor(`${Deno.env.get("SUPABASE_URL")}/functions/v1/payment-webhook`);
  const { data: payment, error } = await svc.from("payments")
    .insert({ request_id: requestId, amount, currency: "TZS", method, msisdn: phone, provider: provider.name })
    .select("id").single();
  if (error || !payment) return json(409, { error: "blocked", detail: error?.message });

  try {
    const r = await provider.initiate({
      paymentId: payment.id, amount, currency: "TZS", method: method as PayMethod, msisdn: phone,
      description: "TUSOME Study Abroad Pathways file-opening fee", callbackUrl: "",
    });
    await svc.from("payments").update({ provider_ref: r.providerRef }).eq("id", payment.id);
    if (r.status === "failed") await svc.rpc("complete_payment", { pid: payment.id, new_status: "failed", ref: r.providerRef, reason: r.message ?? "Declined" });
    return json(200, { paymentId: payment.id, status: r.status, redirectUrl: r.redirectUrl, message: r.message });
  } catch (e) {
    await svc.rpc("complete_payment", { pid: payment.id, new_status: "failed", reason: e instanceof Error ? e.message : "Provider error" });
    return json(502, { paymentId: payment.id, status: "failed", error: "provider_error" });
  }
});
