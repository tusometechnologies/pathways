// Screen 1: the profession the student wants, with autocomplete from the
// staff-editable profession list.
import { findProfession, suggestProfessions } from "@tusome/pathways-core";
import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ActionBar, Field, Notice, Progress } from "../ui/kit.tsx";

export const TOTAL_STEPS = 12; // profession + 10 questions + "about you"

export function ProfessionScreen() {
  const { t, lang, c } = useI18n();
  const { request, patch, config } = useApp();
  const [text, setText] = useState(request?.professionText ?? "");
  const [focused, setFocused] = useState(false);
  const [tried, setTried] = useState(false);

  const match = findProfession(text, config.professions);
  const suggestions = focused && !match ? suggestProfessions(text, config.professions, lang) : [];
  const name = (p: (typeof config.professions)[number]) => (lang === "sw" ? p.nameSw : p.nameEn);

  const next = async () => {
    setTried(true);
    if (!text.trim()) return;
    await patch({ professionText: text.trim(), professionId: match?.id ?? null, fields: match?.fields ?? [] });
    navigate("/q/1");
  };

  return (
    <>
      <Progress step={1} total={TOTAL_STEPS} />
      <h1>{t("professionQ")}</h1>
      <Field label={t("professionQ")} hint={t("professionHint")} error={tried && !text.trim() ? t("required") : null}>
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          autoComplete="off"
          enterKeyHint="next"
          aria-autocomplete="list"
        />
      </Field>
      {suggestions.length > 0 && (
        <ul className="suggest" role="listbox">
          {suggestions.map((p) => (
            <li key={p.id}>
              <button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => setText(name(p))}>
                {name(p)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {match?.regulated && (
        <Notice kind="warn">
          <strong>{t("regulatedTitle")}.</strong> {c("regulated_notice")}
        </Notice>
      )}
      {text.trim().length > 2 && !match && !suggestions.length && <Notice>{t("professionUnknown")}</Notice>}
      <ActionBar onBack={() => navigate("/")} onNext={next} />
    </>
  );
}
