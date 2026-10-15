import type { Lang, Profession } from "./types.ts";

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const names = (p: Profession) => [p.nameEn, p.nameSw, ...p.aliases].map(fold).filter(Boolean);

/** Exact match on name or alias (EN or SW), ignoring case, accents and punctuation. */
export const findProfession = (text: string, list: Profession[]): Profession | null => {
  const q = fold(text);
  if (!q) return null;
  return list.find((p) => names(p).includes(q)) ?? null;
};

/** Autocomplete: names that start with the query first, then names that contain it. */
export const suggestProfessions = (text: string, list: Profession[], lang: Lang, limit = 6): Profession[] => {
  const q = fold(text);
  if (!q) return [];
  const rank = (p: Profession) => {
    const ns = names(p);
    if (ns.some((n) => n.startsWith(q))) return 0;
    if (ns.some((n) => n.split(" ").some((w) => w.startsWith(q)))) return 1;
    if (ns.some((n) => n.includes(q))) return 2;
    return 3;
  };
  return list
    .map((p) => ({ p, r: rank(p) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || (lang === "sw" ? a.p.nameSw : a.p.nameEn).localeCompare(lang === "sw" ? b.p.nameSw : b.p.nameEn))
    .slice(0, limit)
    .map((x) => x.p);
};
