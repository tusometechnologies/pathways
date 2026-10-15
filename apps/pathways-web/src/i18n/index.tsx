import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "@tusome/pathways-core";
import { en, type Strings } from "./en.ts";
import { sw } from "./sw.ts";
import { store } from "../lib/storage.ts";

export type Key = keyof typeof en;
type Vars = Record<string, string | number>;

/** Staff-editable content (disclosure, fee terms, FAQ, privacy, ui.* overrides). */
export type ContentMap = Record<string, { en?: string; sw?: string }>;

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: Key, vars?: Vars) => string;
  /** Content from the database, in the current language, falling back to English. */
  c: (key: string) => string;
  setContent: (c: ContentMap) => void;
}

const Ctx = createContext<I18n | null>(null);

export const fill = (s: string, vars?: Vars) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k]))) : s;

const initialLang = (): Lang => {
  const saved = store.get<Lang>("lang");
  if (saved === "en" || saved === "sw") return saved;
  return navigator.language?.toLowerCase().startsWith("en") ? "en" : "sw";
};

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [content, setContent] = useState<ContentMap>({});
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    store.set("lang", l);
    document.documentElement.lang = l;
  }, []);
  const value = useMemo<I18n>(() => {
    const table: Strings = lang === "sw" ? sw : en;
    return {
      lang,
      setLang,
      setContent,
      t: (k, vars) => fill(content[`ui.${k}`]?.[lang] || table[k] || en[k] || String(k), vars),
      c: (key) => content[key]?.[lang] || content[key]?.en || "",
    };
  }, [lang, content, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("I18nProvider missing");
  return v;
};

export const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  sw: ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ago", "Sep", "Okt", "Nov", "Des"],
};

export const fmtDate = (iso: string | null | undefined, lang: Lang) => {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS[lang][d.getMonth()]} ${d.getFullYear()}`;
};

export const fmtNum = (n: number) => Math.round(n).toLocaleString("en-GB");
