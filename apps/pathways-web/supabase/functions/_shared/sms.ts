// Beem SMS (same contract as the TABASAM send-sms-beem function, confirmed by
// TUSOME on 2026-10-12): POST https://apisms.beem.africa/v1/send, Basic auth,
// numbers as 255XXXXXXXXX. Sender ID for this service [TO FILL / VERIFY with
// Beem]: the default "tusome" is the one registered for TABASAM.

export const BEEM_SMS_URL = "https://apisms.beem.africa/v1/send";

export const toBeemNumber = (phone: string): string | null => {
  let d = phone.trim().replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(d)) return null;
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "255" + d.slice(1);
  else if (d.length === 9) d = "255" + d;
  if (d.startsWith("255")) return /^255[67]\d{8}$/.test(d) ? d : null;
  return d.length >= 8 && d.length <= 15 ? d : null;
};

export const buildBeemSms = (
  cfg: { apiKey: string; secretKey: string; senderId: string },
  phone: string,
  message: string,
): { url: string; init: RequestInit } => {
  const dest = toBeemNumber(phone);
  if (!dest) throw new Error("Invalid phone number");
  return {
    url: BEEM_SMS_URL,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${btoa(`${cfg.apiKey}:${cfg.secretKey}`)}` },
      body: JSON.stringify({ source_addr: cfg.senderId, schedule_time: "", encoding: 0, message, recipients: [{ recipient_id: 1, dest_addr: dest }] }),
    },
  };
};

/** Fills {placeholders}; unknown ones become empty so no raw braces reach a student. */
export const renderTemplate = (tpl: string, values: Record<string, unknown>): string =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => (values[k] === undefined || values[k] === null ? "" : String(values[k]))).replace(/\s{2,}/g, " ").trim();
