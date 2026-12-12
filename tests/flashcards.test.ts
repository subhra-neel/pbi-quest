import { describe, expect, test } from "vitest";
import { COURSES } from "@/content";
import { allCards, BOX_DAYS, buildRound, DAY_MS, deckStats, eligibleCards, mergeCards, rateCard, type CardState } from "@/lib/flashcards";
import { emptyProgress, mergeProgress } from "@/lib/store";

const NOW = 1_000 * DAY_MS;

describe("rating", () => {
  test("knew it moves a card up a box; shaky sends it back to tomorrow", () => {
    const a = rateCard(undefined, "knew", NOW);
    expect(a.box).toBe(2);
    expect(a.due).toBe(NOW + BOX_DAYS[2] * DAY_MS);
    const b = rateCard(a, "knew", NOW);
    expect(b.box).toBe(3);
    const c = rateCard({ box: 5, due: 0, last: 0 }, "knew", NOW);
    expect(c.box).toBe(5); // capped
    const d = rateCard(c, "shaky", NOW);
    expect(d).toEqual({ box: 1, due: NOW + DAY_MS, last: NOW });
  });
  test("intervals are 1, 3, 7, 16, 35 days", () => {
    expect(BOX_DAYS.slice(1)).toEqual([1, 3, 7, 16, 35]);
  });
});

describe("decks", () => {
  const cards = allCards(COURSES);
  test("every concept card in the courses is a flashcard", () => {
    const concepts = COURSES.flatMap((c) => c.units.flatMap((u) => u.lessons.flatMap((l) => l.exercises.filter((e) => e.type === "concept"))));
    expect(cards.length).toBe(concepts.length);
    expect(cards.length).toBeGreaterThan(100);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  });
  test("only finished lessons count, unless a lesson is named", () => {
    const done = { "dax-u1-l1": {}, "sql-u1-l1": {} };
    const el = eligibleCards(cards, done);
    expect(el.length).toBeGreaterThan(0);
    expect(el.every((c) => c.lesson.id === "dax-u1-l1" || c.lesson.id === "sql-u1-l1")).toBe(true);
    expect(eligibleCards(cards, done, { lang: "sql" }).every((c) => c.lang === "sql")).toBe(true);
    const one = eligibleCards(cards, {}, { lesson: "m-u1-l1" });
    expect(one.length).toBeGreaterThan(0);
    expect(one.every((c) => c.lesson.id === "m-u1-l1")).toBe(true);
  });
  test("a round puts overdue cards first, then new ones; later cards wait", () => {
    const pool = cards.slice(0, 6);
    const states: Record<string, CardState> = {
      [pool[0].id]: { box: 2, due: NOW + DAY_MS, last: 0 }, // not due
      [pool[1].id]: { box: 1, due: NOW - 3 * DAY_MS, last: 0 }, // most overdue
      [pool[2].id]: { box: 3, due: NOW - DAY_MS, last: 0 },
    };
    const round = buildRound(pool, states, NOW, { size: 4 });
    expect(round.map((c) => c.id)).toEqual([pool[1].id, pool[2].id, pool[3].id, pool[4].id]);
    expect(deckStats(pool, states, NOW)).toEqual({ due: 2, fresh: 3, solid: 0, total: 6 });
    const none = Object.fromEntries(pool.map((c) => [c.id, { box: 4, due: NOW + 9 * DAY_MS, last: 0 }]));
    expect(buildRound(pool, none, NOW)).toEqual([]);
    expect(buildRound(pool, none, NOW, { fill: true, size: 3 })).toHaveLength(3);
  });
  test("merging keeps the most recent rating per card, and progress sync keeps cards", () => {
    const a = { x: { box: 2, due: 5, last: 10 }, y: { box: 1, due: 1, last: 1 } };
    const b = { x: { box: 1, due: 2, last: 5 }, y: { box: 3, due: 9, last: 9 } };
    expect(mergeCards(a, b)).toEqual({ x: a.x, y: b.y });
    const p1 = { ...emptyProgress(), cards: a, updatedAt: 2 };
    const p2 = { ...emptyProgress(), cards: b, updatedAt: 1 };
    expect(mergeProgress(p1, p2).cards).toEqual({ x: a.x, y: b.y });
    // Progress saved before flashcards existed has no `cards` at all.
    const old = { ...emptyProgress(), updatedAt: 3 } as Partial<typeof p1>;
    delete old.cards;
    expect(mergeProgress(old as typeof p1, p2).cards).toEqual(b);
  });
});
