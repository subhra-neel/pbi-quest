"use client";
import type { Lesson } from "@/content/types";
import type { Lang } from "@/lib/engines/types";
import { LessonPlayer } from "@/components/lesson-player";

export function LessonGate({ lang, lesson, unitTitle, nextHref }: { lang: Lang; lesson: Lesson; unitTitle: string; nextHref?: string }) {
  void unitTitle;
  return <LessonPlayer lang={lang} lessonId={lesson.id} title={lesson.title} exercises={lesson.exercises} backHref={`/learn/${lang}`} nextHref={nextHref} />;
}
