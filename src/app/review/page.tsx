"use client";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { COURSES, findExercise } from "@/content";
import type { ExerciseWithId } from "@/content/types";
import type { Lang } from "@/lib/engines/types";
import { LessonPlayer } from "@/components/lesson-player";
import { seededShuffle } from "@/components/exercises";
import { useHydrated, useProgress } from "@/lib/store";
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
    if (mode === "mistakes") {
      pool = Object.entries(p.mistakes)
        .sort((a, b) => b[1].count - a[1].count)
        .map(([id]) => findExercise(id)?.exercise)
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
    return { picked, lang };
  }, [hydrated, mode, langParam, p.mistakes, p.lessons, seed]);

  if (!session) return null;
  if (session.picked.length === 0) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-bold">{mode === "mistakes" ? "No mistakes to fix" : "Nothing to practise yet"}</h1>
        <p className="text-muted">{mode === "mistakes" ? "Every exercise you've missed has been corrected." : "Finish a lesson first — practice draws from lessons you've completed."}</p>
        <Link href="/" className="rounded-xl bg-ink px-5 py-3 font-semibold text-surface">
          Back to learning
        </Link>
      </main>
    );
  }
  // Exercises from several languages: the player is keyed per-exercise language.
  return <MixedPlayer exercises={session.picked} fallbackLang={session.lang} mode={mode} />;
}

function MixedPlayer({ exercises, fallbackLang, mode }: { exercises: ExerciseWithId[]; fallbackLang: Lang; mode: string }) {
  const langs = new Set(exercises.map((e) => e.id.split("-")[0]));
  const lang = langs.size === 1 ? (exercises[0].id.split("-")[0] as Lang) : fallbackLang;
  const title = mode === "mistakes" ? "Fix past mistakes" : mode === "code" ? "Hands-on drill" : "Mixed review";
  return <LessonPlayer lang={lang} lessonId={`practice-${mode}`} title={title} exercises={exercises} practice backHref="/practice" />;
}

export default function ReviewPage() {
  return (
    <Suspense>
      <ReviewInner />
    </Suspense>
  );
}
