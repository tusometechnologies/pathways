// Sends queued notifications. Run every minute (pg_cron + pg_net, or a
// scheduled call) with the service key. SMS goes through Beem. WhatsApp
// (WhatsApp Business API provider) and email (e.g. Resend or SES) are
// [TO FILL]: until configured, those rows are marked "skipped".
import { json, serviceClient } from "../_shared/http.ts";
import { buildBeemSms, renderTemplate } from "../_shared/sms.ts";

Deno.serve(async (req) => {
  if (req.headers.get("Authorization") !== `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) return json(401, { error: "Unauthorised" });
  const svc = serviceClient();
  const { data: queued } = await svc.from("notifications").select("*").eq("status", "queued").lt("attempts", 3).order("created_at").limit(50);
  const { data: tpls } = await svc.from("content").select("key, lang, body").like("key", "tpl.%");
  const appUrl = Deno.env.get("PATHWAYS_APP_URL") ?? "";
  let sent = 0;
  for (const n of queued ?? []) {
    const tpl = tpls?.find((t) => t.key === `tpl.${n.template}` && t.lang === n.lang) ?? tpls?.find((t) => t.key === `tpl.${n.template}` && t.lang === "en");
    if (!tpl) {
      await svc.from("notifications").update({ status: "failed", error: "No template" }).eq("id", n.id);
      continue;
    }
    const text = renderTemplate(tpl.body, { ...n.payload, link: `${appUrl}/#/file` });
    try {
      if (n.channel === "sms") {
        const { url, init } = buildBeemSms(
          { apiKey: Deno.env.get("BEEM_API_KEY") ?? "", secretKey: Deno.env.get("BEEM_SECRET_KEY") ?? "", senderId: Deno.env.get("BEEM_SENDER_ID") || "tusome" },
          n.to_address, text);
        const res = await fetch(url, init);
        const body = await res.json().catch(() => null);
        if (!res.ok || body?.successful !== true) throw new Error(`Beem ${res.status} ${body?.message ?? ""}`);
        await svc.from("notifications").update({ status: "sent", sent_at: new Date().toISOString(), attempts: n.attempts + 1 }).eq("id", n.id);
        sent++;
      } else {
        await svc.from("notifications").update({ status: "skipped", error: `${n.channel} provider not configured` }).eq("id", n.id);
      }
    } catch (e) {
      await svc.from("notifications").update({ attempts: n.attempts + 1, error: e instanceof Error ? e.message : String(e),
        status: n.attempts + 1 >= 3 ? "failed" : "queued" }).eq("id", n.id);
    }
  }
  return json(200, { processed: queued?.length ?? 0, sent });
});
