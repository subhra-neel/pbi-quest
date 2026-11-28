import type { Lang } from "@/lib/engines/types";

export const LANGS: Lang[] = ["dax", "m", "sql", "python", "r"];

export const LANG_META: Record<Lang, { label: string; mark: string; color: string; soft: string; ink: string }> = {
  dax: { label: "DAX", mark: "fx", color: "var(--dax)", soft: "var(--dax-soft)", ink: "var(--dax-ink)" },
  m: { label: "Power Query M", mark: "M", color: "var(--m)", soft: "var(--m-soft)", ink: "var(--m-ink)" },
  sql: { label: "SQL", mark: "SQL", color: "var(--sql)", soft: "var(--sql-soft)", ink: "var(--sql-ink)" },
  python: { label: "Python", mark: "py", color: "var(--py)", soft: "var(--py-soft)", ink: "var(--py-ink)" },
  r: { label: "R", mark: "R", color: "var(--r)", soft: "var(--r-soft)", ink: "var(--r-ink)" },
};

export function isLang(x: string): x is Lang {
  return (LANGS as string[]).includes(x);
}
