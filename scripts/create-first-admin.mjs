#!/usr/bin/env node
// Creates the first Admin of a new Supabase project — the one step that needs
// the service-role key. Everyone else is invited from Staff → Staff.
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<key> \
//   APP_URL=https://<app domain> node scripts/create-first-admin.mjs <email> "<Full name>"
//
// Sends an invitation email (the project's SMTP must be set up). The person
// chooses a password from the email, signs in and sets up 2-factor.
const [email, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(" ").trim();
const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, APP_URL: app } = process.env;
if (!email || !name || !url || !key || !app) {
  console.error('Usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… APP_URL=… node scripts/create-first-admin.mjs <email> "<Full name>"');
  process.exit(1);
}
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
const invite = await fetch(`${url}/auth/v1/invite?redirect_to=${encodeURIComponent(`${app}/?staff-invite=1`)}`, {
  method: "POST",
  headers,
  body: JSON.stringify({ email, data: { full_name: name } }),
});
const user = await invite.json();
if (!invite.ok) {
  console.error("Invitation failed:", user.msg ?? user.message ?? JSON.stringify(user));
  process.exit(1);
}
const staff = await fetch(`${url}/rest/v1/staff`, {
  method: "POST",
  headers: { ...headers, Prefer: "resolution=merge-duplicates" },
  body: JSON.stringify({ user_id: user.id, role: "admin", full_name: name, email: email.toLowerCase(), active: true }),
});
if (!staff.ok) {
  console.error("Could not add the staff row:", await staff.text());
  process.exit(1);
}
console.log(`Invitation sent to ${email}. ${name} is an Admin once they accept it and set up 2-factor.`);
