// Payment provider interface. Pure TypeScript (no Deno APIs) so it can be
// unit-tested in Node. The real Tanzanian aggregator is [TO FILL]: Selcom,
// AzamPay, Pesapal or DPO [VERIFY integration, fees and settlement terms].
// Until it is chosen and contracted, only the sandbox provider exists.

export type PayMethod = "mpesa" | "mixx" | "airtel" | "halopesa" | "card";

export interface InitiateRequest {
  paymentId: string;
  amount: number;
  currency: string;
  method: PayMethod;
  /** E.164 number for the USSD push; null for card. */
  msisdn: string | null;
  description: string;
  callbackUrl: string;
}

export interface InitiateResult {
  /** "pending": the USSD prompt was sent (or card page opened); the final status comes later. */
  status: "pending" | "failed";
  providerRef: string | null;
  /** For card payments: the hosted payment page. */
  redirectUrl?: string;
  message?: string;
}

export interface CallbackResult {
  paymentId: string;
  status: "success" | "failed";
  providerRef: string | null;
  reason?: string;
}

export interface PaymentProvider {
  name: string;
  initiate(req: InitiateRequest): Promise<InitiateResult>;
  /** Verifies the provider's signature and reads the result. Throws if the signature is wrong. */
  parseCallback(body: string, headers: Record<string, string>): Promise<CallbackResult>;
}

/**
 * Sandbox: no money moves. The last digit of the phone number picks the
 * outcome so testers can try every path:
 *   …1 fails, …2 stays pending (to test the 30-minute staff alert),
 *   anything else succeeds. Card payments always succeed.
 * The outcome is delivered through the same webhook path as a real provider,
 * signed with PAYMENTS_SANDBOX_SECRET.
 */
export const sandboxOutcome = (msisdn: string | null): "success" | "failed" | "pending" => {
  const last = (msisdn ?? "").slice(-1);
  return last === "1" ? "failed" : last === "2" ? "pending" : "success";
};

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export const hmac = async (secret: string, body: string): Promise<string> => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
};

/** Constant-time comparison of two hex strings. */
export const safeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

export const sandboxProvider = (secret: string, deliver: (body: string, signature: string) => Promise<void>): PaymentProvider => ({
  name: "sandbox",
  async initiate(req) {
    const outcome = req.method === "card" ? "success" : sandboxOutcome(req.msisdn);
    const providerRef = `SBX-${req.paymentId.slice(0, 8).toUpperCase()}`;
    if (outcome !== "pending") {
      const body = JSON.stringify({ paymentId: req.paymentId, status: outcome, providerRef, reason: outcome === "failed" ? "Sandbox: declined" : undefined });
      await deliver(body, await hmac(secret, body));
    }
    return { status: "pending", providerRef, message: "Sandbox: no money moves." };
  },
  async parseCallback(body, headers) {
    const sig = headers["x-sandbox-signature"] ?? "";
    if (!secret || !safeEqual(sig, await hmac(secret, body))) throw new Error("Bad signature");
    const b = JSON.parse(body);
    if (!b.paymentId || !["success", "failed"].includes(b.status)) throw new Error("Bad callback");
    return { paymentId: b.paymentId, status: b.status, providerRef: b.providerRef ?? null, reason: b.reason };
  },
});

/** Methods the payment screen offers. Mobile money first (Section 1). */
export const PAY_METHODS: PayMethod[] = ["mpesa", "mixx", "airtel", "halopesa", "card"];
