// POST { requestId } → runs the matching engine for the caller's request,
// logs the run (Section 4.6) and returns the cards to show.
// Reads the request as the caller (RLS), the catalogue with the service key.
import { budgetGap, findProfession, professionFromRow, programmeFromRow, runMatch, settingsFromValue, universityFromRow } from "../_shared/core.ts";
import type { ScreeningAnswers } from "../_shared/core.ts";
import { json, preflight, serviceClient, userClient } from "../_shared/http.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const { requestId } = await req.json().catch(() => ({}));
  if (!requestId) return json(400, { error: "requestId is required" });

  const user = userClient(req);
  const { data: request, error } = await user.from("requests").select("*").eq("id", requestId).maybeSingle();
  if (error || !request) return json(404, { error: "Request not found" });

  const svc = serviceClient();
  const [{ data: settingsRow }, { data: progRows }, { data: uniRows }, { data: profRows }] = await Promise.all([
    svc.from("settings").select("value").eq("key", "matching").maybeSingle(),
    svc.from("programmes").select("*").eq("active", true),
    svc.from("universities").select("*"),
    svc.from("professions").select("*").eq("active", true),
  ]);
  const settings = settingsFromValue(settingsRow?.value);
  const programmes = (progRows ?? []).map(programmeFromRow);
  const universities = (uniRows ?? []).map(universityFromRow);
  const professions = (profRows ?? []).map(professionFromRow);

  const profession = request.profession_id
    ? professions.find((p) => p.id === request.profession_id) ?? null
    : findProfession(request.profession_text ?? "", professions);
  const fields: string[] = profession?.fields ?? request.fields ?? [];
  const input = { answers: request.answers as ScreeningAnswers, fields };
  const result = runMatch(input, programmes, universities, settings, new Date());
  const gap = budgetGap(input, programmes, universities, settings);
  const noMatch = result.noMatch || (result.shown.length === 0 && !result.tanzaniaOption);

  await svc.from("match_runs").insert({
    request_id: requestId,
    engine_version: result.engineVersion,
    inputs: { ...input, professionId: profession?.id ?? null },
    settings,
    result,
    shown: result.shown.map((s) => s.programmeId),
    tanzania_option: result.tanzaniaOption?.programmeId ?? null,
    no_match: noMatch,
    run_by: (await user.auth.getUser()).data.user?.id ?? null,
  });
  await svc.from("requests").update({ no_match: noMatch, budget_gap: gap, fields, profession_id: profession?.id ?? null }).eq("id", requestId);
  if (noMatch) {
    await svc.from("staff_alerts").insert({ kind: "no_match", request_id: requestId, message: `No verified programme for "${request.profession_text}".` });
  }

  // Display data comes from the student-facing view only.
  const ids = [...result.shown.map((s) => s.programmeId), ...(result.tanzaniaOption ? [result.tanzaniaOption.programmeId] : [])];
  const { data: listed } = ids.length ? await svc.from("listed_programmes").select("*").in("id", ids) : { data: [] };
  return json(200, {
    shown: result.shown,
    tanzaniaOption: result.tanzaniaOption,
    fewerBecause: result.fewerBecause,
    noMatch,
    regulated: profession?.regulated ?? false,
    programmes: listed ?? [],
    rates: settings.rates,
  });
});
