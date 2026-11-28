import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { COURSES, getCourse } from "@/content";
import { PathView } from "@/components/path-view";

export function generateStaticParams() {
  return COURSES.map((c) => ({ lang: c.lang }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: getCourse(lang)?.name ?? "Course" };
}

export default async function LearnPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const course = getCourse(lang);
  if (!course) notFound();
  return <PathView course={course} />;
}
