/**
 * One search index over everything you can jump to: lessons, concepts (with
 * their analogies), error messages, projects and pages. Used by the
 * Ctrl/⌘ + K palette. Pure, so it is unit-tested (tests/search.test.ts).
 */
import type { Course } from "@/content/types";
import type { ErrorEntry } from "@/content/errors";
import type { Lang } from "@/lib/engines/types";

export type HitKind = "page" | "lesson" | "concept" | "error" | "project";

export interface SearchItem {
  kind: HitKind;
  title: string;
  /** Second line: where it lives. */
  sub: string;
  href: string;
  lang?: Lang;
  /** Extra text matched (lower weight than the title). */
  text?: string;
}

export const PAGES: SearchItem[] = [
  { kind: "page", title: "Learn", sub: "Home: continue where you left off", href: "/" },
  { kind: "page", title: "Flashcards", sub: "Revise concepts in 3 minutes", href: "/revise", text: "revise recap revision cards spaced" },
  { kind: "page", title: "Practice", sub: "Daily test, due reviews, mistakes, drills", href: "/practice", text: "review mistakes drill" },
  { kind: "page", title: "Daily test", sub: "Practice", href: "/review?mode=daily" },
  { kind: "page", title: "Fix mistakes", sub: "Practice", href: "/review?mode=mistakes" },
  { kind: "page", title: "Hands-on drill", sub: "Practice: 4 coding challenges", href: "/review?mode=code", text: "code coding" },
  { kind: "page", title: "Projects", sub: "Business cases solved end to end", href: "/projects" },
  { kind: "page", title: "Playground", sub: "Run any code against the model, or your own data", href: "/playground", text: "sandbox csv excel upload your data" },
  { kind: "page", title: "Dataset", sub: "Pedal & Co tables and downloads", href: "/dataset", text: "tables model download xlsx csv" },
  { kind: "page", title: "Analyst's playbook", sub: "From a business question to a slide", href: "/playbook", text: "insight checklist slide" },
  { kind: "page", title: "Profile", sub: "Settings, hearts, daily goal", href: "/profile", text: "settings unlock all hearts goal" },
];

export function buildIndex(courses: Course[], errors: Record<string, ErrorEntry[]>, projects: { id: string; title: string; summary: string }[]): SearchItem[] {
  const out: SearchItem[] = [...PAGES];
  for (const c of courses) {
    out.push({ kind: "page", title: `${c.name} course`, sub: `${c.units.length} units`, href: `/learn/${c.lang}`, lang: c.lang, text: c.tagline });
    out.push({ kind: "page", title: `${c.name} handbook`, sub: "Every concept with its analogy", href: `/guide/${c.lang}`, lang: c.lang, text: "cheat sheet" });
    out.push({ kind: "page", title: `${c.name} errors`, sub: "Error messages and fixes", href: `/errors/${c.lang}`, lang: c.lang });
    out.push({ kind: "page", title: `${c.name} checkpoint exam`, sub: "20 minutes on what you've finished", href: `/exam/${c.lang}`, lang: c.lang });
    c.units.forEach((u, ui) => {
      for (const l of u.lessons) {
        out.push({ kind: "lesson", title: l.title, sub: `${c.name} · Unit ${ui + 1}: ${u.title}`, href: `/lesson/${l.id}`, lang: c.lang, text: u.summary });
        for (const e of l.exercises)
          if (e.type === "concept") out.push({ kind: "concept", title: e.title, sub: `${c.name} · ${l.title}`, href: `/guide/${c.lang}#${e.id}`, lang: c.lang, text: `${e.body} ${e.analogy ?? ""} ${e.code ?? ""}` });
      }
    });
  }
  for (const [lang, list] of Object.entries(errors))
    for (const e of list) out.push({ kind: "error", title: e.message, sub: `${courses.find((c) => c.lang === lang)?.name ?? lang} error · ${e.where}`, href: `/errors/${lang}#${e.id}`, lang: lang as Lang, text: `${e.why} ${e.fix.join(" ")}` });
  for (const p of projects) out.push({ kind: "project", title: p.title, sub: "Project", href: `/projects/${p.id}`, text: p.summary });
  return out;
}

const KIND_WEIGHT: Record<HitKind, number> = { page: 6, lesson: 4, concept: 3, project: 2, error: 1 };

const fold = (s: string) => s.toLowerCase().replace(/[`*_]/g, "");

/** Every word of the query must appear somewhere; titles count most. */
export function search(index: SearchItem[], query: string, limit = 30): SearchItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { item: SearchItem; score: number }[] = [];
  for (const item of index) {
    const title = fold(item.title);
    const head = `${title} ${fold(item.sub)}`;
    const body = item.text ? fold(item.text) : "";
    let score = 0;
    let ok = true;
    for (const w of words) {
      if (title.startsWith(w)) score += 30;
      else if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) score += 20;
      else if (title.includes(w)) score += 12;
      else if (head.includes(w)) score += 6;
      else if (body.includes(w)) score += 2;
      else {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    if (title === fold(query).trim()) score += 40;
    scored.push({ item, score: score + KIND_WEIGHT[item.kind] });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.item);
}
