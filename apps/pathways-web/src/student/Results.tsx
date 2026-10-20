// Screen 3: up to 3 matches as swipeable cards (stacked on desktop), plus the
// "Option in Tanzania" card when rule 5 applies.
import { useEffect, useRef, useState } from "react";
import type { ChosenRank, MatchResponse } from "../backend/types.ts";
import { useI18n, type Key } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { store } from "../lib/storage.ts";
import { useApp } from "../state.tsx";
import { ErrorText, Loading, Notice } from "../ui/kit.tsx";
import { relevantScholarships, type Scholarship, type ScreeningAnswers } from "@tusome/pathways-core";
import { ScholarshipCard } from "../public/ScholarshipCard.tsx";
import { LinkContact } from "./LinkContact.tsx";
import { ProgrammeCard } from "./ProgrammeCard.tsx";

const cacheKey = (id: string) => `match:${id}`;

export function Results() {
  const { t, c } = useI18n();
  const { backend, request, patch, config } = useApp();
  const [res, setRes] = useState<MatchResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [chosen, setChosen] = useState<string[]>(request?.chosenProgrammeIds ?? []);
  const [firstRank, setFirstRank] = useState<ChosenRank | null>(request?.chosenRank ?? null);
  const [active, setActive] = useState(0);
  const [asked, setAsked] = useState(false);
  const swipe = useRef<HTMLDivElement>(null);
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  useEffect(() => {
    backend.publicScholarships().then(setScholarships).catch(() => setScholarships([]));
  }, [backend]);

  useEffect(() => {
    if (!request) return;
    // Re-run only when the answers changed since the last run (each run is logged).
    const sig = JSON.stringify([request.answers, request.professionText]);
    const cached = store.get<{ sig: string; res: MatchResponse }>(cacheKey(request.id));
    if (cached?.sig === sig) {
      setRes(cached.res);
      return;
    }
    backend
      .runMatch(request.id)
      .then((r) => {
        setRes(r);
        store.set(cacheKey(request.id), { sig, res: r });
        if (!request.resultsViewedAt) patch({ resultsViewedAt: new Date().toISOString() });
      })
      .catch(setError);
  }, [backend, request?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorText error={error} />;
  if (!res || !request) return <Loading />;

  const byId = new Map(res.programmes.map((p) => [p.id, p]));
  const cards = [
    ...res.shown.map((s, i) => ({ s, rank: String(i + 1) as ChosenRank, label: t("option", { n: i + 1 }), tz: false })),
    ...(res.tanzaniaOption ? [{ s: res.tanzaniaOption, rank: "tz" as ChosenRank, label: t("optionTz"), tz: true }] : []),
  ].filter((x) => byId.has(x.s.programmeId));

  const toggle = (id: string, rank: ChosenRank) => {
    if (chosen.includes(id)) setChosen(chosen.filter((x) => x !== id));
    else if (chosen.length < 3) {
      setChosen([...chosen, id]);
      if (!chosen.length) setFirstRank(rank);
    }
  };

  const go = async () => {
    if (request.fileNumber) {
      // The file is open: a counsellor approves programme changes.
      await backend.requestProgrammeChange(request.id, chosen).catch(setError);
      navigate("/file");
      return;
    }
    await patch({ chosenProgrammeIds: chosen, chosenRank: firstRank, optionChosenAt: new Date().toISOString() });
    navigate("/confirm");
  };

  const talk = async () => {
    await backend.requestCounsellor(request.id).catch(() => undefined);
    setAsked(true);
  };

  const onScroll = () => {
    const el = swipe.current;
    if (el) setActive(Math.round(el.scrollLeft / el.clientWidth));
  };
  const goTo = (i: number) => swipe.current?.scrollTo({ left: i * swipe.current.clientWidth, behavior: "smooth" });

  return (
    <>
      <h1>{t("resultsTitle")}</h1>
      {res.regulated && (
        <Notice kind="warn">
          <strong>{t("regulatedTitle")}.</strong> {c("regulated_notice")}
        </Notice>
      )}
      {cards.length === 0 ? (
        <Notice kind="info">
          <strong>{t("noMatchTitle")}.</strong> {t("noMatchBody")}
        </Notice>
      ) : (
        <>
          <p className="muted">{t("resultsIntro")}</p>
          <p className="small">{t("chooseHint")}</p>
          <div className="swipe" ref={swipe} onScroll={onScroll}>
            {cards.map(({ s, label, tz, rank }) => (
              <ProgrammeCard
                key={s.programmeId}
                p={byId.get(s.programmeId)!}
                scored={s}
                rates={config.settings.rates}
                label={label}
                tz={tz}
                chosen={chosen.includes(s.programmeId)}
                onChoose={() => toggle(s.programmeId, rank)}
              />
            ))}
          </div>
          {cards.length > 1 && (
            <div className="dots" role="tablist">
              {cards.map((x, i) => (
                <button key={i} role="tab" aria-current={active === i} aria-label={x.label} onClick={() => goTo(i)} />
              ))}
            </div>
          )}
        </>
      )}
      {res.shown.length < 3 && res.fewerBecause.length > 0 && (
        <div className="card">
          <h3>{t("fewerTitle")}</h3>
          <ul className="reasons">
            {res.fewerBecause
              .filter((r) => ["budget", "destination", "level", "intake", "language"].includes(r))
              .slice(0, 3)
              .map((r) => (
                <li key={r}>{t(`fewer_${r}` as Key)}</li>
              ))}
          </ul>
        </div>
      )}
      {(() => {
        const a = request.answers as ScreeningAnswers;
        if (!a.studyLevel) return null;
        const mine = relevantScholarships(a, request.fields, scholarships, new Date());
        if (!mine.length) return null;
        return (
          <section aria-label={t("schForYou")}>
            <h2>{t("schForYou")}</h2>
            <p className="small muted">{c("scholarships_note")}</p>
            <div className="browse-grid">
              {mine.slice(0, 3).map((s) => (
                <ScholarshipCard key={s.id} s={s} />
              ))}
            </div>
            {mine.length > 3 && (
              <a className="btn block" href="#/scholarships">
                {t("schSeeAll")}
              </a>
            )}
          </section>
        );
      })()}
      <LinkContact />
      <p className="small muted">{c("disclosure")}</p>
      {asked && <Notice kind="ok">{t("counsellorRequested")}</Notice>}
      <div className="grid2 noprint" style={{ marginBottom: 16 }}>
        <button className="btn" onClick={talk} disabled={asked}>
          {t("talkFirst")}
        </button>
        <button className="btn" onClick={() => navigate("/q/1")}>
          {t("changeAnswers")}
        </button>
      </div>
      {cards.length > 0 && (
        <div className="actionbar">
          <button className="btn primary" disabled={!chosen.length} onClick={go}>
            {chosen.length ? t("continueWith", { n: chosen.length }) : t("continue")}
          </button>
        </div>
      )}
    </>
  );
}
