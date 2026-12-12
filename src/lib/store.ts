"use client";
/**
 * Learner progress, kept in localStorage and (when signed in) mirrored to
 * Supabase. A tiny external store so every component sees the same state.
 */
import { useSyncExternalStore } from "react";
import { mergeCards, rateCard, type CardState, type Rating } from "./flashcards";

export interface LessonRecord {
  completedAt: number;
  times: number;
  bestMistakes: number;
}

export interface Progress {
  version: 1;
  xp: number;
  lessons: Record<string, LessonRecord>;
  activity: Record<string, number>; // "YYYY-MM-DD" -> xp earned that day
  streak: { count: number; lastDay: string | null; freezes: number };
  hearts: { count: number; updatedAt: number };
  mistakes: Record<string, { count: number; lastAt: number }>; // exercise id
  achievements: Record<string, number>;
  settings: { dailyGoal: number; hearts: boolean; unlockAll: boolean; sound: boolean; name: string };
  drafts: Record<string, string>; // playground drafts per language
  codeSolved: number;
  /** Checkpoint exams per language: best and latest score (0–100). */
  exams: Record<string, ExamRecord>;
  /** Power BI Desktop lab checklists: project id -> ticked item indexes. */
  labs: Record<string, number[]>;
  /** The latest daily test taken: its day and first-try score. */
  daily?: DailyRecord;
  /** Concept flashcards: exercise id -> Leitner state. */
  cards: Record<string, CardState>;
  updatedAt: number;
}

export interface DailyRecord {
  date: string;
  correct: number;
  total: number;
}

export interface ExamRecord {
  best: number;
  last: number;
  attempts: number;
  at: number;
}

export const EXAM_PASS = 70;

export const MAX_HEARTS = 5;
const HEART_REFILL_MS = 20 * 60 * 1000;
const KEY = "pbi-quest:v1";

export function emptyProgress(): Progress {
  return {
    version: 1,
    xp: 0,
    lessons: {},
    activity: {},
    streak: { count: 0, lastDay: null, freezes: 1 },
    hearts: { count: MAX_HEARTS, updatedAt: Date.now() },
    mistakes: {},
    achievements: {},
    settings: { dailyGoal: 30, hearts: true, unlockAll: false, sound: true, name: "" },
    drafts: {},
    codeSolved: 0,
    exams: {},
    labs: {},
    cards: {},
    updatedAt: 0,
  };
}

let state: Progress = emptyProgress();
let loaded = false;
const listeners = new Set<() => void>();
const changeHooks = new Set<(p: Progress) => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) state = { ...emptyProgress(), ...JSON.parse(raw) };
  } catch {
    /* private mode or corrupt data: start fresh */
  }
  state = refillHearts(state);
}

function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked */
  }
}

export function getProgress(): Progress {
  load();
  return state;
}

export function setProgress(next: Progress, opts: { silent?: boolean } = {}) {
  state = next;
  persist();
  listeners.forEach((l) => l());
  if (!opts.silent) changeHooks.forEach((h) => h(state));
}

export function update(fn: (p: Progress) => Progress) {
  load();
  setProgress({ ...fn(state), updatedAt: Date.now() });
}

export function onChange(fn: (p: Progress) => void): () => void {
  changeHooks.add(fn);
  return () => {
    changeHooks.delete(fn);
  };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const serverSnapshot = emptyProgress();

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, getProgress, () => serverSnapshot);
}

/** True after the first client render, so pages can avoid flashing defaults. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export function today(d = new Date()): string {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function dayDiff(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

export function refillHearts(p: Progress): Progress {
  if (p.hearts.count >= MAX_HEARTS) return p;
  const gained = Math.floor((Date.now() - p.hearts.updatedAt) / HEART_REFILL_MS);
  if (gained <= 0) return p;
  const count = Math.min(MAX_HEARTS, p.hearts.count + gained);
  return { ...p, hearts: { count, updatedAt: count >= MAX_HEARTS ? Date.now() : p.hearts.updatedAt + gained * HEART_REFILL_MS } };
}

export function nextHeartIn(p: Progress): number | null {
  if (p.hearts.count >= MAX_HEARTS) return null;
  return Math.max(0, HEART_REFILL_MS - (Date.now() - p.hearts.updatedAt));
}

/** Streak as it stands today (a missed day shows 0 until the next lesson). */
export function liveStreak(p: Progress): number {
  if (!p.streak.lastDay) return 0;
  const gap = dayDiff(p.streak.lastDay, today());
  if (gap <= 1) return p.streak.count;
  if (gap === 2 && p.streak.freezes > 0) return p.streak.count;
  return 0;
}

export function loseHeart() {
  update((p) => {
    if (!p.settings.hearts) return p;
    const r = refillHearts(p);
    const count = Math.max(0, r.hearts.count - 1);
    return { ...r, hearts: { count, updatedAt: r.hearts.count >= MAX_HEARTS ? Date.now() : r.hearts.updatedAt } };
  });
}

export function gainHeart() {
  update((p) => ({ ...p, hearts: { count: Math.min(MAX_HEARTS, p.hearts.count + 1), updatedAt: p.hearts.updatedAt } }));
}

export function recordMistake(exerciseId: string) {
  update((p) => ({
    ...p,
    mistakes: { ...p.mistakes, [exerciseId]: { count: (p.mistakes[exerciseId]?.count ?? 0) + 1, lastAt: Date.now() } },
  }));
}

export function clearMistake(exerciseId: string) {
  update((p) => {
    if (!p.mistakes[exerciseId]) return p;
    const rest = { ...p.mistakes };
    delete rest[exerciseId];
    return { ...p, mistakes: rest };
  });
}

export interface LessonResult {
  lessonId: string;
  mistakes: number;
  codeSolved: number;
  practice?: boolean;
}

export interface Reward {
  xp: number;
  perfect: boolean;
  streak: number;
  streakExtended: boolean;
  goalReached: boolean;
  newAchievements: string[];
}

export function completeLesson(r: LessonResult): Reward {
  const before = getProgress();
  const prev = before.lessons[r.lessonId];
  const perfect = r.mistakes === 0;
  const xp = (r.practice ? 8 : prev ? 6 : 12) + r.codeSolved * 3 + (perfect ? 5 : 0);
  const day = today();
  const todayXpBefore = before.activity[day] ?? 0;

  let streak = before.streak;
  let streakExtended = false;
  if (streak.lastDay !== day) {
    const gap = streak.lastDay ? dayDiff(streak.lastDay, day) : 99;
    if (gap === 1) streak = { ...streak, count: streak.count + 1, lastDay: day };
    else if (gap === 2 && streak.freezes > 0) streak = { count: streak.count + 1, lastDay: day, freezes: streak.freezes - 1 };
    else streak = { ...streak, count: 1, lastDay: day };
    streakExtended = true;
    if (streak.count % 7 === 0) streak = { ...streak, freezes: Math.min(3, streak.freezes + 1) };
  }

  const lessons = r.practice
    ? before.lessons
    : {
        ...before.lessons,
        [r.lessonId]: {
          completedAt: Date.now(),
          times: (prev?.times ?? 0) + 1,
          bestMistakes: Math.min(prev?.bestMistakes ?? 99, r.mistakes),
        },
      };

  const next: Progress = {
    ...before,
    xp: before.xp + xp,
    lessons,
    streak,
    activity: { ...before.activity, [day]: todayXpBefore + xp },
    codeSolved: before.codeSolved + r.codeSolved,
  };
  const newAchievements = checkAchievements(next, { perfect }).filter((a) => !before.achievements[a]);
  for (const a of newAchievements) next.achievements = { ...next.achievements, [a]: Date.now() };
  update(() => next);
  return {
    xp,
    perfect,
    streak: streak.count,
    streakExtended,
    goalReached: todayXpBefore < before.settings.dailyGoal && todayXpBefore + xp >= before.settings.dailyGoal,
    newAchievements,
  };
}

/** Record a finished checkpoint exam. XP and streak work like a practice session. */
export function completeExam(lang: string, correct: number, total: number, codeSolved: number): Reward & { score: number; bestBefore: number | null } {
  const score = total ? Math.round((correct / total) * 100) : 0;
  const prev = getProgress().exams?.[lang];
  const reward = completeLesson({ lessonId: `exam-${lang}`, mistakes: total - correct, codeSolved, practice: true });
  const bonus = score >= EXAM_PASS ? 20 : 5;
  const had = getProgress().achievements;
  const earned = [score >= EXAM_PASS ? "exam-pass" : "", score === 100 ? "exam-perfect" : ""].filter((a) => a && !had[a]);
  update((p) => {
    const day = today();
    const exams = { ...(p.exams ?? {}), [lang]: { best: Math.max(prev?.best ?? 0, score), last: score, attempts: (prev?.attempts ?? 0) + 1, at: Date.now() } };
    const next = { ...p, exams, xp: p.xp + bonus, activity: { ...p.activity, [day]: (p.activity[day] ?? 0) + bonus } };
    if (score >= EXAM_PASS && !next.achievements["exam-pass"]) next.achievements = { ...next.achievements, "exam-pass": Date.now() };
    if (score === 100 && !next.achievements["exam-perfect"]) next.achievements = { ...next.achievements, "exam-perfect": Date.now() };
    return next;
  });
  return { ...reward, xp: reward.xp + bonus, newAchievements: [...reward.newAchievements, ...earned], score, bestBefore: prev?.best ?? null };
}

/** Record today's daily test (the session itself is scored like practice). */
export function recordDaily(correct: number, total: number) {
  update((p) => ({ ...p, daily: { date: today(), correct, total } }));
}

// ---------------------------------------------------------------------------
// Spaced review
// ---------------------------------------------------------------------------

/** Days until a finished lesson is due again, by how many times it's been done or reviewed. */
export const REVIEW_DAYS = [2, 7, 21, 60];
const DAY_MS = 86_400_000;

/** Course lessons whose review is due (oldest first). */
export function dueLessons(p: Pick<Progress, "lessons">, now = Date.now()): string[] {
  return Object.entries(p.lessons)
    .filter(([id]) => /^(dax|m|sql|python|r)-u\d+-l\d+$/.test(id))
    .filter(([, rec]) => now - rec.completedAt >= REVIEW_DAYS[Math.min(rec.times, REVIEW_DAYS.length) - 1] * DAY_MS)
    .sort((a, b) => a[1].completedAt - b[1].completedAt)
    .map(([id]) => id);
}

/** After a review session: push each lesson to its next interval. */
export function markReviewed(lessonIds: string[]) {
  update((p) => {
    const lessons = { ...p.lessons };
    for (const id of lessonIds) {
      const rec = lessons[id];
      if (rec) lessons[id] = { ...rec, completedAt: Date.now(), times: rec.times + 1 };
    }
    return { ...p, lessons };
  });
}

/** Rate a concept flashcard ("knew" or "shaky") and schedule its return. */
export function rateConcept(id: string, rating: Rating, now = Date.now()) {
  update((p) => ({ ...p, cards: { ...(p.cards ?? {}), [id]: rateCard(p.cards?.[id], rating, now) } }));
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export const ACHIEVEMENTS: { id: string; title: string; detail: string }[] = [
  { id: "first-lesson", title: "First measure", detail: "Finish your first lesson" },
  { id: "perfect", title: "Clean refresh", detail: "Finish a lesson with no mistakes" },
  { id: "streak-3", title: "Three-day streak", detail: "Practise three days in a row" },
  { id: "streak-7", title: "Weekly refresh", detail: "Practise seven days in a row" },
  { id: "streak-30", title: "Scheduled refresh", detail: "Practise thirty days in a row" },
  { id: "code-10", title: "Hands on", detail: "Solve 10 coding challenges" },
  { id: "code-50", title: "Power user", detail: "Solve 50 coding challenges" },
  { id: "xp-500", title: "500 XP", detail: "Earn 500 XP" },
  { id: "xp-2000", title: "2,000 XP", detail: "Earn 2,000 XP" },
  { id: "polyglot", title: "Polyglot", detail: "Finish a lesson in all five languages" },
  { id: "calculate", title: "CALCULATE whisperer", detail: "Finish the CALCULATE unit in DAX" },
  { id: "time-lord", title: "Time intelligence", detail: "Finish the time intelligence unit in DAX" },
  { id: "exam-pass", title: "Checkpoint passed", detail: `Score ${EXAM_PASS}% or more in a checkpoint exam` },
  { id: "exam-perfect", title: "Full marks", detail: "Score 100% in a checkpoint exam" },
];

function checkAchievements(p: Progress, ctx: { perfect: boolean }): string[] {
  const out: string[] = [];
  const done = Object.keys(p.lessons);
  if (done.length >= 1) out.push("first-lesson");
  if (ctx.perfect) out.push("perfect");
  if (p.streak.count >= 3) out.push("streak-3");
  if (p.streak.count >= 7) out.push("streak-7");
  if (p.streak.count >= 30) out.push("streak-30");
  if (p.codeSolved >= 10) out.push("code-10");
  if (p.codeSolved >= 50) out.push("code-50");
  if (p.xp >= 500) out.push("xp-500");
  if (p.xp >= 2000) out.push("xp-2000");
  if (["dax", "m", "sql", "python", "r"].every((l) => done.some((d) => d.startsWith(l + "-")))) out.push("polyglot");
  if (["dax-u4-l1", "dax-u4-l2", "dax-u4-l3"].every((d) => p.lessons[d])) out.push("calculate");
  if (["dax-u8-l1", "dax-u8-l2", "dax-u8-l3"].every((d) => p.lessons[d])) out.push("time-lord");
  return out;
}

// ---------------------------------------------------------------------------
// Merging (for cloud sync)
// ---------------------------------------------------------------------------

export function mergeProgress(a: Progress, b: Progress): Progress {
  const lessons = { ...a.lessons };
  for (const [k, v] of Object.entries(b.lessons)) {
    const x = lessons[k];
    lessons[k] = !x ? v : { completedAt: Math.max(x.completedAt, v.completedAt), times: Math.max(x.times, v.times), bestMistakes: Math.min(x.bestMistakes, v.bestMistakes) };
  }
  const activity = { ...a.activity };
  for (const [k, v] of Object.entries(b.activity)) activity[k] = Math.max(activity[k] ?? 0, v);
  const newer = (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a;
  return {
    ...newer,
    xp: Math.max(a.xp, b.xp),
    lessons,
    activity,
    streak: (b.streak.lastDay ?? "") > (a.streak.lastDay ?? "") || ((b.streak.lastDay ?? "") === (a.streak.lastDay ?? "") && b.streak.count > a.streak.count) ? b.streak : a.streak,
    achievements: { ...b.achievements, ...a.achievements },
    mistakes: { ...a.mistakes, ...b.mistakes },
    codeSolved: Math.max(a.codeSolved, b.codeSolved),
    drafts: { ...a.drafts, ...b.drafts },
    exams: mergeExams(a.exams ?? {}, b.exams ?? {}),
    labs: mergeLabs(a.labs ?? {}, b.labs ?? {}),
    cards: mergeCards(a.cards, b.cards),
    daily: (b.daily?.date ?? "") > (a.daily?.date ?? "") ? b.daily : (a.daily ?? b.daily),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}

function mergeExams(a: Record<string, ExamRecord>, b: Record<string, ExamRecord>): Record<string, ExamRecord> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const x = out[k];
    out[k] = !x ? v : { best: Math.max(x.best, v.best), last: x.at >= v.at ? x.last : v.last, attempts: Math.max(x.attempts, v.attempts), at: Math.max(x.at, v.at) };
  }
  return out;
}

function mergeLabs(a: Record<string, number[]>, b: Record<string, number[]>): Record<string, number[]> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = [...new Set([...(out[k] ?? []), ...v])].sort((x, y) => x - y);
  return out;
}

export function toggleLabItem(projectId: string, index: number) {
  update((p) => {
    const cur = new Set(p.labs?.[projectId] ?? []);
    if (cur.has(index)) cur.delete(index);
    else cur.add(index);
    return { ...p, labs: { ...(p.labs ?? {}), [projectId]: [...cur].sort((x, y) => x - y) } };
  });
}
