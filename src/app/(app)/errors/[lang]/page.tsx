import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { COURSES, getCourse } from "@/content";
import { ERROR_GLOSSARY } from "@/content/errors";
import { LangMark } from "@/components/lang-mark";
import { ErrorList } from "@/components/error-list";

export function generateStaticParams() {
  return COURSES.map((c) => ({ lang: c.lang }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${getCourse(lang)?.name ?? ""} errors` };
}

export default async function ErrorsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const course = getCourse(lang);
  if (!course) notFound();
  // Plain data only: the match patterns stay on the server.
  const entries = ERROR_GLOSSARY[course.lang].map(({ match: _match, ...e }) => e);
  return (
    <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav className="flex gap-2 overflow-x-auto lg:sticky lg:top-24 lg:flex-col lg:self-start" aria-label="Error glossaries">
        {COURSES.map((c) => (
          <Link key={c.lang} href={`/errors/${c.lang}`} aria-current={c.lang === lang ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${c.lang === lang ? "bg-surface text-ink shadow-[inset_3px_0_0_var(--ink)]" : "text-muted hover:text-ink"}`}>
            <LangMark lang={c.lang} size={22} />
            {c.name}
          </Link>
        ))}
      </nav>
      <article className="flex min-w-0 flex-col gap-6">
        <header>
          <h1 className="text-[2.1rem] font-bold">{course.name} errors</h1>
          <p className="max-w-[64ch] text-muted">
            The errors you&rsquo;ll meet most often writing {course.name} in Power BI: what the message means, why it happens and how to fix it, with a broken and a fixed example. A few entries are silent traps that give wrong numbers without any error.
          </p>
          <p className="mt-2 text-sm">
            <Link href={`/guide/${course.lang}`} className="underline underline-offset-2">
              {course.name} handbook
            </Link>
            <span className="text-muted"> · every concept from the course</span>
          </p>
        </header>
        <ErrorList lang={course.lang} entries={entries} />
      </article>
    </div>
  );
}
