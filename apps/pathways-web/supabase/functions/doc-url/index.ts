// POST { documentId } → a download link valid for 5 minutes. Access is checked
// as the caller (RLS on documents) and every view is logged.
import { json, preflight, serviceClient, userClient } from "../_shared/http.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const { documentId } = await req.json().catch(() => ({}));
  if (!documentId) return json(400, { error: "documentId is required" });
  const user = userClient(req);
  const { data: doc } = await user.from("documents").select("id, storage_path").eq("id", documentId).maybeSingle();
  if (!doc?.storage_path) return json(404, { error: "Not found" });
  const svc = serviceClient();
  const { data: me } = await user.auth.getUser();
  await svc.from("document_access_log").insert({ document_id: doc.id, user_id: me.user?.id ?? null });
  const { data, error } = await svc.storage.from("student-docs").createSignedUrl(doc.storage_path, 300);
  if (error) return json(500, { error: "Could not create link" });
  return json(200, { url: data.signedUrl, expiresIn: 300 });
});
