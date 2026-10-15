/**
 * Normalises a phone number to E.164 (+255712345678). Accepts Tanzanian local
 * forms (0712 345 678, 712345678, 255…, 00255…) and other international
 * numbers. Tanzanian mobiles are checked strictly (6 or 7 after 255).
 */
export const normalizePhone = (input: string): string | null => {
  let d = input.trim().replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(d)) return null;
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "255" + d.slice(1);
  else if (d.length === 9) d = "255" + d;
  if (d.startsWith("255")) return /^255[67]\d{8}$/.test(d) ? `+${d}` : null;
  return d.length >= 8 && d.length <= 15 ? `+${d}` : null;
};

/** wa.me link for click-to-WhatsApp. */
export const whatsappLink = (phone: string, text = ""): string | null => {
  const n = normalizePhone(phone);
  if (!n) return null;
  return `https://wa.me/${n.slice(1)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
