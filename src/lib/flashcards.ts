/**
 * Concept flashcards: every concept card from a finished lesson becomes a flip
 * card, scheduled Leitner-style. "Knew it" moves a card up a box (it comes back
 * later); "Shaky" drops it to box 1 (back tomorrow).
 *
 * Pure functions only, so the rules are unit-tested (tests/flashcards.test.ts).
 */
import type { Course, ExerciseWithId, Lesson, Unit } from "@/content/types";
import type { Lang } from "@/lib/engines/types";

export interface CardState {
  /** Leitner box, 1–5. */
  box: number;
  /** When the card is next due (ms). */
  due: number;
  /** Last rated (ms), used to merge two devices' progress. */
  last: number;
}

export type ConceptEx = Extract<ExerciseWithId, { type: "concept" }>;

export interface Card {
  id: string;
  lang: Lang;
  courseName: string;
  unit: Unit;
  unitIndex: number;
  lesson: Lesson;
  concept: ConceptEx;
}

export const DAY_MS = 86_400_000;
/** Days until a card returns, by box (index 0 unused). */
export const BOX_DAYS = [0, 1, 3, 7, 16, 35];
export const MAX_BOX = 5;
export const ROUND_SIZE = 10;

export type Rating = "knew" | "shaky";

export function rateCard(prev: CardState | undefined, rating: Rating, now: number): CardState {
  const box = rating === "shaky" ? 1 : Math.min(MAX_BOX, Math.max(prev?.box ?? 1, 1) + 1);
  return { box, due: now + BOX_DAYS[box] * DAY_MS, last: now };
}

/** Every concept card in the courses, in course order. */
export function allCards(courses: Course[]): Card[] {
  const out: Card[] = [];
  for (const c of courses)
    c.units.forEach((unit, unitIndex) => {
      for (const lesson of unit.lessons)
        for (const ex of lesson.exercises)
          if (ex.type === "concept") out.push({ id: ex.id, lang: c.lang, courseName: c.name, unit, unitIndex, lesson, concept: ex as ConceptEx });
    });
  return out;
}

export interface DeckFilter {
  lang?: string | null;
  lesson?: string | null;
}

/** Cards you can revise: from finished lessons (or one named lesson, finished or not). */
export function eligibleCards(cards: Card[], done: Record<string, unknown>, f: DeckFilter = {}): Card[] {
  if (f.lesson) return cards.filter((c) => c.lesson.id === f.lesson);
  return cards.filter((c) => done[c.lesson.id] && (!f.lang || c.lang === f.lang));
}

export function deckStats(cards: Card[], states: Record<string, CardState>, now: number) {
  let due = 0;
  let fresh = 0;
  let solid = 0;
  for (const c of cards) {
    const s = states[c.id];
    if (!s) fresh++;
    else if (s.due <= now) due++;
    else if (s.box >= 3) solid++;
  }
  return { due, fresh, solid, total: cards.length };
}

/**
 * A round: due cards first (most overdue first), then new ones in course order.
 * With `fill`, tops up with the cards due soonest so there is always something
 * to revise (used for "revise anyway" and single-lesson recaps).
 */
export function buildRound(cards: Card[], states: Record<string, CardState>, now: number, opts: { size?: number; fill?: boolean } = {}): Card[] {
  const size = opts.size ?? ROUND_SIZE;
  const due = cards.filter((c) => states[c.id] && states[c.id].due <= now).sort((a, b) => states[a.id].due - states[b.id].due);
  const fresh = cards.filter((c) => !states[c.id]);
  let round = [...due, ...fresh].slice(0, size);
  if (opts.fill && round.length < size) {
    const rest = cards.filter((c) => !round.includes(c)).sort((a, b) => (states[a.id]?.due ?? 0) - (states[b.id]?.due ?? 0));
    round = [...round, ...rest].slice(0, size);
  }
  return round;
}

/** Keep the newer rating of each card (two devices, one learner). */
export function mergeCards(a: Record<string, CardState> = {}, b: Record<string, CardState> = {}): Record<string, CardState> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.last > out[k].last) out[k] = v;
  return out;
}
