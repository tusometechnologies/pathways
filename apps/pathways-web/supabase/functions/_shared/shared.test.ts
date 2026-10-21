import { describe, expect, it } from "vitest";
import { hmac, safeEqual, sandboxOutcome, sandboxProvider } from "./payments.ts";
import { buildBeemSms, renderTemplate, toBeemNumber } from "./sms.ts";

describe("sandbox payments", () => {
  it("phone's last digit picks the outcome", () => {
    expect(["+255712000000", "+255712000001", "+255712000002"].map(sandboxOutcome)).toEqual(["success", "failed", "pending"]);
  });
  it("delivers a signed callback that parses back; rejects a forged one", async () => {
    let delivered: [string, string] | null = null;
    const p = sandboxProvider("s3cret", async (b, s) => void (delivered = [b, s]));
    const r = await p.initiate({ paymentId: "abcdef12-0000", amount: 50000, currency: "TZS", method: "mpesa", msisdn: "+255712000000", description: "", callbackUrl: "" });
    expect(r.status).toBe("pending");
    const [body, sig] = delivered!;
    expect(await p.parseCallback(body, { "x-sandbox-signature": sig })).toMatchObject({ paymentId: "abcdef12-0000", status: "success" });
    await expect(p.parseCallback(body.replace("success", "failed"), { "x-sandbox-signature": sig })).rejects.toThrow();
  });
  it("pending numbers send no callback", async () => {
    let called = false;
    await sandboxProvider("k", async () => void (called = true)).initiate({ paymentId: "x", amount: 1, currency: "TZS", method: "airtel", msisdn: "0682000002", description: "", callbackUrl: "" });
    expect(called).toBe(false);
  });
  it("helpers", async () => {
    expect(safeEqual(await hmac("k", "a"), await hmac("k", "a"))).toBe(true);
    expect(safeEqual(await hmac("k", "a"), await hmac("k", "b"))).toBe(false);
  });
});

describe("SMS", () => {
  it("formats numbers and messages", () => {
    expect(toBeemNumber("+255 712 345 678")).toBe("255712345678");
    const { init } = buildBeemSms({ apiKey: "a", secretKey: "b", senderId: "tusome" }, "0712345678", "Hi");
    expect(JSON.parse(init.body as string).recipients[0].dest_addr).toBe("255712345678");
    expect(renderTemplate("File {file_number}. {missing} Receipt {receipt}", { file_number: "SA-2026-001", receipt: "R1" })).toBe("File SA-2026-001. Receipt R1");
  });
});

import { normaliseInvite } from "./staff.ts";
describe("staff invitations", () => {
  it("normalises and validates", () => {
    expect(normaliseInvite({ email: " Asha@Tusome.ac.tz ", fullName: " Asha M ", role: "counsellor" }).value).toEqual({
      email: "asha@tusome.ac.tz", fullName: "Asha M", role: "counsellor", phone: null,
    });
    expect(normaliseInvite({ email: "bad", fullName: "A B", role: "admin" }).error).toMatch(/email/);
    expect(normaliseInvite({ email: "a@b.co", fullName: "A B", role: "owner" }).error).toMatch(/role/);
    expect(normaliseInvite({ email: "a@b.co", fullName: "A", role: "dri" }).error).toMatch(/name/);
  });
});

import { allowOrigin, corsHeaders, parseOrigins } from "./cors.ts";
describe("CORS origins", () => {
  const list = parseOrigins(" https://pathways.tusome.ac.tz/, https://pathways-blue-ten.vercel.app ");
  it("allows each listed app address and nothing else", () => {
    expect(allowOrigin("https://pathways.tusome.ac.tz", list)).toBe("https://pathways.tusome.ac.tz");
    expect(allowOrigin("https://pathways-blue-ten.vercel.app", list)).toBe("https://pathways-blue-ten.vercel.app");
    expect(allowOrigin("https://evil.example", list)).toBeNull();
    expect(allowOrigin(null, list)).toBeNull();
    expect(corsHeaders("https://evil.example", list)["Access-Control-Allow-Origin"]).toBeUndefined();
  });
  it("unset or * allows any origin (local development)", () => {
    expect(parseOrigins(undefined)).toBe("*");
    expect(allowOrigin("http://localhost:5180", parseOrigins("*"))).toBe("*");
  });
});
