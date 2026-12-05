/**
 * Which exercises a test may use. Exams, the daily test and "Fix mistakes"
 * only ever draw from lessons the learner has finished, so nobody is tested
 * on something they haven't been taught yet.
 */
import type { Course, ExerciseWithId, Lesson, Unit } from "@/content/types";
import { seededShuffle } from "./shuffle";

export const unitIdOf = (exId: string) => exId.split("-").slice(0, 2).join("-");
export const lessonIdOf = (exId: string) => exId.split("-").slice(0, 3).join("-");

type Done = Record<string, unknown>;

/** Finished lessons of a course, grouped by unit (units with none are left out). */
export function finishedByUnit(course: Course, done: Done): { unit: Unit; lessons: Lesson[] }[] {
  return course.units.map((unit) => ({ unit, lessons: unit.lessons.filter((l) => done[l.id]) })).filter((x) => x.lessons.length > 0);
}

// ---------------------------------------------------------------------------
// Checkpoint exams
// ---------------------------------------------------------------------------

/** Lessons a course needs finished before its exam opens. */
export const EXAM_MIN_LESSONS = 3;
const QUIZ_MAX = 12;
const quizTypes = new Set(["mcq", "fill", "arrange", "match"]);

/**
 * An exam from finished lessons only: quiz questions spread round-robin across
 * the finished units (up to 12), then 2–3 hands-on challenges from different units.
 */
export function buildExam(course: Course, done: Done, seed: string): ExerciseWithId[] {
  const groups = finishedByUnit(course, done);
  const pools = seededShuffle(groups, seed + "u").map((g) =>
    seededShuffle(
      g.lessons.flatMap((l) => l.exercises.filter((e) => quizTypes.has(e.type))),
      seed + g.unit.id,
    ),
  );
  const quiz: ExerciseWithId[] = [];
  for (let round = 0; quiz.length < QUIZ_MAX && pools.some((p) => p.length > round); round++) {
    for (const p of pools) {
      if (quiz.length >= QUIZ_MAX) break;
      if (p[round]) quiz.push(p[round]);
    }
  }
  const codeCount = course.lang === "python" || course.lang === "r" ? 2 : 3;
  const codePool = seededShuffle(
    groups.flatMap((g) => g.lessons.flatMap((l) => l.exercises.filter((e) => e.type === "code"))),
    seed + "c",
  );
  const code: ExerciseWithId[] = [];
  const usedUnits = new Set<string>();
  for (const e of codePool) {
    if (code.length >= codeCount) break;
    if (usedUnits.has(unitIdOf(e.id))) continue;
    usedUnits.add(unitIdOf(e.id));
    code.push(e);
  }
  // With few units finished, allow a second challenge from the same unit.
  for (const e of codePool) {
    if (code.length >= codeCount) break;
    if (!code.includes(e)) code.push(e);
  }
  return [...seededShuffle(quiz, seed + "q"), ...code];
}

// ---------------------------------------------------------------------------
// Mistakes
// ---------------------------------------------------------------------------

/** Mistake ids whose lesson is finished (mistakes from half-done lessons wait until it's finished). */
export function mistakesInScope(mistakes: Record<string, { count: number }>, done: Done): string[] {
  return Object.entries(mistakes)
    .filter(([id]) => done[lessonIdOf(id)])
    .sort((a, b) => b[1].count - a[1].count)
    .map(([id]) => id);
}

// ---------------------------------------------------------------------------
// Daily test
// ---------------------------------------------------------------------------

export const DAILY_SIZE = 6;

/**
 * Today's test: up to 2 questions from lessons due for review, 1 past mistake,
 * the rest spread over other finished lessons, then 1 hands-on challenge (more
 * when the finished lessons don't have enough quiz questions). Seeded by
 * the date, so it's the same test all day.
 */
export function buildDailyTest(opts: {
  courses: Course[];
  done: Done;
  due: string[];
  mistakes: string[];
  date: string;
  find: (exId: string) => ExerciseWithId | undefined;
}): ExerciseWithId[] {
  const { courses, done, due, mistakes, date, find } = opts;
  const lessons = courses.flatMap((c) => c.units.flatMap((u) => u.lessons)).filter((l) => done[l.id]);
  if (!lessons.length) return [];
  const quizOf = (l: Lesson) => l.exercises.filter((e) => e.type !== "concept" && e.type !== "code");
  const picked: ExerciseWithId[] = [];
  const usedLessons = new Set<string>();
  const add = (e: ExerciseWithId | undefined) => {
    if (!e || picked.some((x) => x.id === e.id)) return false;
    picked.push(e);
    usedLessons.add(lessonIdOf(e.id));
    return true;
  };
  const byId = new Map(lessons.map((l) => [l.id, l]));

  for (const id of due.slice(0, 2)) {
    const l = byId.get(id);
    if (l) add(seededShuffle(quizOf(l), date + id)[0]);
  }
  const mistake = mistakes.map(find).find((e) => e && e.type !== "code");
  add(mistake);

  const quizSlots = DAILY_SIZE - 1;
  for (const l of seededShuffle(lessons, date + "l")) {
    if (picked.length >= quizSlots) break;
    if (usedLessons.has(l.id)) continue;
    add(seededShuffle(quizOf(l), date + l.id)[0]);
  }
  // Fewer finished lessons than slots: take more questions from the same lessons.
  for (const e of seededShuffle(lessons.flatMap(quizOf), date + "x")) {
    if (picked.length >= quizSlots) break;
    add(e);
  }
  // One hands-on challenge, or more when the finished lessons have few quiz questions.
  const codeWanted = Math.max(1, DAILY_SIZE - picked.length);
  const code = seededShuffle(
    lessons.flatMap((l) => l.exercises.filter((e) => e.type === "code")),
    date + "c",
  ).slice(0, codeWanted);
  return [...seededShuffle(picked, date + "q"), ...code];
}
