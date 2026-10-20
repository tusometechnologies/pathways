import { useEffect, useState, type ReactNode } from "react";
import { useI18n, type Key } from "../i18n/index.tsx";

export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; hint?: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="radio" aria-checked={value === o.value} className="choice" onClick={() => onChange(o.value)}>
          <span className="tick" aria-hidden />
          <span>
            {o.label}
            {o.hint && <small>{o.hint}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function MultiChoice<T extends string>({
  options,
  values,
  onToggle,
  label,
}: {
  options: { value: T; label: string }[];
  values: T[];
  onToggle: (v: T) => void;
  label: string;
}) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={values.includes(o.value)} className="choice multi" onClick={() => onToggle(o.value)}>
          <span className="tick" aria-hidden />
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="field">
      <span>
        {label}
        {hint && <span className="hint">{hint}</span>}
      </span>
      {children}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
    </label>
  );
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function Progress({ step, total }: { step: number; total: number }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="progress" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-label={t("stepOf", { n: step, total })}>
        <span style={{ width: `${Math.round((step / total) * 100)}%` }} />
      </div>
      <div className="steplabel">
        <span>{t("stepOf", { n: step, total })}</span>
      </div>
    </div>
  );
}

export function ActionBar({ onBack, onNext, nextLabel, disabled, busy }: { onBack?: () => void; onNext: () => void; nextLabel?: string; disabled?: boolean; busy?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="actionbar">
      {onBack && (
        <button type="button" className="btn back" onClick={onBack} aria-label={t("back")}>
          ←
        </button>
      )}
      <button type="button" className="btn primary" onClick={onNext} disabled={disabled || busy}>
        {busy ? t("saving") : nextLabel ?? t("next")}
      </button>
    </div>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "warn" | "ok" | "bad"; children: ReactNode }) {
  return (
    <div className={`notice ${kind}`} role={kind === "bad" ? "alert" : undefined}>
      {children}
    </div>
  );
}

/** Very small Markdown subset for staff-edited texts: "## heading", "- list item" and paragraphs. */
const Block = ({ text }: { text: string }) => {
  const lines = text.split("\n");
  if (lines.every((l) => l.startsWith("- ")))
    return (
      <ul>
        {lines.map((l, i) => (
          <li key={i}>{l.slice(2)}</li>
        ))}
      </ul>
    );
  return <p>{text}</p>;
};

export function Prose({ text }: { text: string }) {
  return (
    <div className="prose">
      {text.split(/\n{2,}/).map((block, i) => {
        if (block.startsWith("## ")) {
          const [h, ...rest] = block.split("\n");
          return (
            <div key={i}>
              <h2>{h.slice(3)}</h2>
              {rest.length > 0 && <Block text={rest.join("\n")} />}
            </div>
          );
        }
        return <Block key={i} text={block} />;
      })}
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <p className="muted" role="status">{t("loading")}</p>;
}

export function ErrorText({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (!error) return null;
  return <Notice kind="bad">{error instanceof Error && error.message ? error.message : t("errorGeneric")}</Notice>;
}

export const useOnline = () => {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
};

export const T = ({ k, vars }: { k: Key; vars?: Record<string, string | number> }) => <>{useI18n().t(k, vars)}</>;
