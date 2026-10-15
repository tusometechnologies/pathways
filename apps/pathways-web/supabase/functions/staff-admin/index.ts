// POST { action: "invite", email, fullName, role, phone? }
//   Creates the login, emails an invitation and adds the staff row.
// POST { action: "resend", userId }
//   Sends the invitation again, or a password-reset email if the person
//   has already accepted.
// Only an active Admin with a 2-factor session may call it (checked with
// the caller's own token through public.my_staff_role()).
import { json, preflight, serviceClient, userClient } from "../_shared/http.ts";
import { normaliseInvite } from "../_shared/staff.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const user = userClient(req);
  const { data: role } = await user.rpc("my_staff_role");
  const { data: me } = await user.auth.getUser();
  if (role !== "admin" || !me.user) return json(403, { error: "Only an Admin with 2-factor sign-in can manage staff." });

  const body = await req.json().catch(() => ({}));
  const svc = serviceClient();
  const redirectTo = `${Deno.env.get("PATHWAYS_APP_URL") ?? ""}/?staff-invite=1`;

  if (body.action === "invite") {
    const { value, error } = normaliseInvite(body);
    if (!value) return json(400, { error });

    const { data: existingStaff } = await svc.from("staff").select("user_id, active").eq("email", value.email).maybeSingle();
    if (existingStaff?.active) return json(409, { error: "This person is already an active staff member." });

    let userId: string | null = null;
    const invited = await svc.auth.admin.inviteUserByEmail(value.email, { redirectTo, data: { full_name: value.fullName } });
    if (invited.data.user) userId = invited.data.user.id;
    else {
      // Already has a login (e.g. a former staff member): find it and send a reset link instead.
      for (let page = 1; page <= 20 && !userId; page++) {
        const { data } = await svc.auth.admin.listUsers({ page, perPage: 200 });
        userId = data.users.find((u) => u.email?.toLowerCase() === value.email)?.id ?? null;
        if (!data.users.length) break;
      }
      if (!userId) return json(500, { error: invited.error?.message ?? "Could not create the login." });
      await svc.auth.resetPasswordForEmail(value.email, { redirectTo });
    }

    const { error: insertError } = await svc.from("staff").upsert({
      user_id: userId, role: value.role, full_name: value.fullName, phone: value.phone, email: value.email,
      active: true, invited_by: me.user.id,
    });
    if (insertError) return json(500, { error: insertError.message });
    await svc.from("audit_log").insert({ actor: me.user.id, action: "invite", table_name: "staff", row_id: userId });
    return json(200, { userId });
  }

  if (body.action === "resend") {
    const { data: s } = await svc.from("staff").select("email").eq("user_id", body.userId).maybeSingle();
    if (!s?.email) return json(404, { error: "Staff member not found." });
    const again = await svc.auth.admin.inviteUserByEmail(s.email, { redirectTo });
    if (again.error) await svc.auth.resetPasswordForEmail(s.email, { redirectTo });
    await svc.from("audit_log").insert({ actor: me.user.id, action: "resend_invite", table_name: "staff", row_id: body.userId });
    return json(200, { ok: true });
  }

  return json(400, { error: "Unknown action" });
});
