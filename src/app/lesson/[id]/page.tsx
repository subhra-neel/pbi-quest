import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { allLessons, COURSES, findLesson } from "@/content";
import { LessonGate } from "./gate";

export function generateStaticParams() {
  return COURSES.flatMap((c) => c.units.flatMap((u) => u.lessons.map((l) => ({ id: l.id }))));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: findLesson(id)?.lesson.title ?? "Lesson" };
}

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const hit = findLesson(id);
  if (!hit) notFound();
  const flat = allLessons(hit.course.lang);
  const next = flat[hit.index + 1];
  return <LessonGate lang={hit.course.lang} lesson={hit.lesson} unitTitle={hit.unit.title} nextHref={next ? `/lesson/${next.id}` : undefined} />;
}
