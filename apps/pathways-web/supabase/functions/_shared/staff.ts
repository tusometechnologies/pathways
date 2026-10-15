// Validation for staff invitations. Pure TypeScript: used by the
// staff-admin Edge Function and the web app, and unit-tested in Node.

export const STAFF_ROLES = ["admin", "dri", "counsellor", "finance"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface InviteInput {
  email: string;
  fullName: string;
  role: StaffRole;
  phone?: string | null;
}

export const normaliseInvite = (raw: Record<string, unknown>): { value?: InviteInput; error?: string } => {
  const email = String(raw.email ?? "").trim().toLowerCase();
  const fullName = String(raw.fullName ?? "").trim();
  const role = String(raw.role ?? "") as StaffRole;
  const phone = String(raw.phone ?? "").trim() || null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (fullName.length < 2) return { error: "Enter the person's full name." };
  if (!STAFF_ROLES.includes(role)) return { error: "Choose a role." };
  if (phone && !/^\+?[\d\s()-]{8,20}$/.test(phone)) return { error: "Enter a valid phone number, or leave it empty." };
  return { value: { email, fullName, role, phone } };
};
