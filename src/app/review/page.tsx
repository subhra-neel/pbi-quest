"use client";
import Link from "next/link";
import { Suspense, useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { COURSES, findExercise } from "@/content";
import type { ExerciseWithId } from "@/content/types";
import type { Lang } from "@/lib/engines/types";
import { LessonPlayer } from "@/components/lesson-player";
import { seededShuffle } from "@/lib/shuffle";
import { buildDailyTest, mistakesInScope } from "@/lib/scope";
import { dueLessons, markReviewed, recordDaily, today, useHydrated, useProgress } from "@/lib/store";
import { isLang } from "@/lib/langs";

function ReviewInner() {
  const params = useSearchParams();
  const mode = params.get("mode") ?? "mix";
  const langParam = params.get("lang");
  const p = useProgress();
  const hydrated = useHydrated();
  const [seed] = useState(() => String(Date.now()));

  const session = useMemo(() => {
    if (!hydrated) return null;
    let pool: ExerciseWithId[] = [];
    let reviewed: string[] = [];
    if (mode === "due") {
      // Up to 4 due lessons, oldest first; two exercises from each.
      reviewed = dueLessons({ lessons: p.lessons })
        .filter((id) => !langParam || id.startsWith(langParam + "-"))
        .slice(0, 4);
      for (const id of reviewed) {
        const lesson = findExercise(`${id}-e1`)?.lesson;
        if (lesson) pool.push(...seededShuffle(lesson.exercises.filter((e) => e.type !== "concept"), seed + id).slice(0, 2));
      }
      const lang: Lang = (pool[0]?.id.split("-")[0] as Lang) ?? "dax";
      return { picked: pool, lang, reviewed };
    }
    if (mode === "daily") {
      const picked = buildDailyTest({
        courses: COURSES,
        done: p.lessons,
        due: dueLessons({ lessons: p.lessons }),
        mistakes: mistakesInScope(p.mistakes, p.lessons),
        date: today(),
        find: (id) => findExercise(id)?.exercise,
      });
      const lang: Lang = (picked[0]?.id.split("-")[0] as Lang) ?? "dax";
      return { picked, lang, reviewed };
    }
    if (mode === "mistakes") {
      // Only mistakes from finished lessons: the rest wait until that lesson is done.
      pool = mistakesInScope(p.mistakes, p.lessons)
        .map((id) => findExercise(id)?.exercise)
        .filter((e): e is ExerciseWithId => !!e && (!langParam || e.id.startsWith(langParam + "-")));
    } else {
      const courses = COURSES.filter((c) => !langParam || c.lang === langParam);
      for (const c of courses)
        for (const u of c.units)
          for (const l of u.lessons) {
            if (!p.lessons[l.id]) continue;
            pool.push(...l.exercises.filter((e) => e.type !== "concept" && (mode !== "code" || e.type === "code")));
          }
    }
    const picked = seededShuffle(pool, seed).slice(0, mode === "code" ? 4 : 8);
    const lang: Lang = langParam && isLang(langParam) ? langParam : ((picked[0]?.id.split("-")[0] as Lang) ?? "dax");
    return { picked, lang, reviewed };
  }, [hydrated, mode, langParam, p.mistakes, p.lessons, seed]);

  // Freeze the session once built: finishing exercises changes progress (mistakes cleared,
  // lessons rescheduled), which must not swap the questions mid-session.
  const [frozen, setFrozen] = useState<typeof session>(null);
  if (session && !frozen) setFrozen(session);
  const active = frozen ?? session;
  if (!active) return null;
  if (active.picked.length === 0) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-bold">{mode === "mistakes" ? "No mistakes to fix" : mode === "due" ? "Nothing due for review" : mode === "daily" ? "No daily test yet" : "Nothing to practise yet"}</h1>
        <p className="text-muted">
          {mode === "mistakes"
            ? "Every exercise you've missed in a finished lesson has been corrected. Mistakes from a lesson you haven't finished show up here once you finish it."
            : mode === "due"
              ? "Lessons come back 2, 7, 21 and 60 days after you finish them. Check again tomorrow."
              : "Finish a lesson first — practice draws from lessons you've completed."}
        </p>
        <Link href="/" className="rounded-xl bg-ink px-5 py-3 font-semibold text-surface">
          Back to learning
        </Link>
      </main>
    );
  }
  // Exercises from several languages: the player is keyed per-exercise language.
  return <MixedPlayer exercises={active.picked} fallbackLang={active.lang} mode={mode} reviewed={active.reviewed} />;
}

function MixedPlayer({ exercises, fallbackLang, mode, reviewed }: { exercises: ExerciseWithId[]; fallbackLang: Lang; mode: string; reviewed: string[] }) {
  const langs = new Set(exercises.map((e) => e.id.split("-")[0]));
  const lang = langs.size === 1 ? (exercises[0].id.split("-")[0] as Lang) : fallbackLang;
  const title = mode === "mistakes" ? "Fix past mistakes" : mode === "code" ? "Hands-on drill" : mode === "due" ? "Due for review" : mode === "daily" ? "Daily test" : "Mixed review";
  const onComplete = useCallback(
    (score: { correct: number; total: number }) => {
      if (reviewed.length) markReviewed(reviewed);
      if (mode === "daily") recordDaily(score.correct, score.total);
    },
    [reviewed, mode],
  );
  return <LessonPlayer lang={lang} lessonId={`practice-${mode}`} title={title} exercises={exercises} practice backHref="/practice" onComplete={onComplete} />;
}

export default function ReviewPage() {
  return (
    <Suspense>
      <ReviewInner />
    </Suspense>
  );
}
