import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { COURSES, getCourse } from "@/content";
import { Markdown } from "@/components/markdown";
import { Analogy } from "@/components/exercises";
import { CodeBlock } from "@/components/code-editor";
import { LangMark } from "@/components/lang-mark";

export function generateStaticParams() {
  return COURSES.map((c) => ({ lang: c.lang }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${getCourse(lang)?.name ?? ""} handbook` };
}

export default async function GuidePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const course = getCourse(lang);
  if (!course) notFound();
  return (
    <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav className="flex gap-2 overflow-x-auto lg:sticky lg:top-24 lg:flex-col lg:self-start" aria-label="Handbooks">
        {COURSES.map((c) => (
          <Link key={c.lang} href={`/guide/${c.lang}`} aria-current={c.lang === lang ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${c.lang === lang ? "bg-surface text-ink shadow-[inset_3px_0_0_var(--ink)]" : "text-muted hover:text-ink"}`}>
            <LangMark lang={c.lang} size={22} />
            {c.name}
          </Link>
        ))}
      </nav>
      <article className="flex min-w-0 flex-col gap-10">
        <header>
          <h1 className="text-[2.1rem] font-bold">{course.name} handbook</h1>
          <p className="max-w-[64ch] text-muted">Every idea from the course, with its analogy and an example. Use it as a cheat sheet when you&rsquo;re writing {course.name} in Power BI.</p>
          <p className="mt-2 text-sm">
            <Link href={`/errors/${course.lang}`} className="underline underline-offset-2">
              Common {course.name} errors
            </Link>
            <span className="text-muted"> · what the messages mean and how to fix them</span>
          </p>
          <p className="mt-1 text-sm">
            <Link href="/playbook" className="underline underline-offset-2">
              Analyst&rsquo;s playbook
            </Link>
            <span className="text-muted"> · from a business question to a slide</span>
          </p>
          <p className="mt-1 text-sm">
            <Link href={`/revise?lang=${course.lang}`} className="underline underline-offset-2">
              {course.name} flashcards
            </Link>
            <span className="text-muted"> · revise these ideas from finished lessons in a few minutes</span>
          </p>
        </header>
        {course.units.map((u, ui) => {
          const concepts = u.lessons.flatMap((l) => l.exercises.filter((e) => e.type === "concept").map((e) => ({ e, lesson: l })));
          if (!concepts.length) return null;
          return (
            <section key={u.id} aria-labelledby={`${u.id}-h`}>
              <h2 id={`${u.id}-h`} className="mb-1 text-[1.5rem] font-bold">
                {ui + 1}. {u.title}
              </h2>
              <p className="mb-5 text-muted">{u.summary}</p>
              <div className="flex flex-col gap-6">
                {concepts.map(({ e, lesson }) =>
                  e.type === "concept" ? (
                    <div key={e.id} id={e.id} className="flex scroll-mt-24 flex-col gap-3 rounded-xl border border-line bg-surface p-5 target:border-ink">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-lg font-bold">{e.title}</h3>
                        <Link href={`/lesson/${lesson.id}`} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
                          Practise in “{lesson.title}”
                        </Link>
                      </div>
                      <Markdown text={e.body} className="max-w-[72ch] text-[15.5px] leading-relaxed" />
                      {e.analogy && <Analogy text={e.analogy} />}
                      {e.code && <CodeBlock lang={course.lang} code={e.code} />}
                    </div>
                  ) : null,
                )}
              </div>
            </section>
          );
        })}
      </article>
    </div>
  );
}
