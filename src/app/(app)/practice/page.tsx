"use client";
import Link from "next/link";
import { COURSES } from "@/content";
import { LangMark } from "@/components/lang-mark";
import { IconFlame, IconHeart, IconPractice, IconTerminal, IconTrophy, IconX } from "@/components/icons";
import { DailyCard } from "@/components/daily-card";
import { FlashcardsCard } from "@/components/flashcards-card";
import { EXAM_MIN_LESSONS, mistakesInScope } from "@/lib/scope";
import { dueLessons, EXAM_PASS, useHydrated, useProgress } from "@/lib/store";

export default function PracticePage() {
  const p = useProgress();
  const hydrated = useHydrated();
  const done = Object.keys(p.lessons).length;
  const mistakes = mistakesInScope(p.mistakes, p.lessons).length;
  const due = hydrated ? dueLessons(p).length : 0;
  const card = "flex items-start gap-4 rounded-xl border border-line bg-surface p-5 hover:border-line-strong";
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-[2rem] font-bold">Practice</h1>
        <p className="max-w-[60ch] text-muted">Short sessions built from lessons you&rsquo;ve finished. They don&rsquo;t cost hearts, and each one you complete earns a heart back.</p>
      </div>
      {hydrated && done === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface p-6 text-center">
          <p className="mb-3 text-muted">Practice unlocks after your first lesson.</p>
          <Link href="/" className="rounded-xl bg-ink px-5 py-2.5 font-semibold text-surface">
            Start learning
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <DailyCard className="md:col-span-2" />
          <FlashcardsCard className="md:col-span-2" always />
          <Link href="/review?mode=due" className={card}>
            <IconFlame size={26} className={`mt-0.5 ${due ? "text-[#f08c00]" : "text-muted"}`} />
            <div>
              <div className="font-semibold">Due for review {due > 0 ? `(${due})` : ""}</div>
              <div className="text-sm text-muted">Lessons come back 2, 7, 21 and 60 days after you finish them, right when you&rsquo;d start to forget.</div>
            </div>
          </Link>
          <Link href="/review?mode=mix" className={card}>
            <IconPractice size={26} className="mt-0.5 text-muted" />
            <div>
              <div className="font-semibold">Mixed review</div>
              <div className="text-sm text-muted">8 exercises drawn from everything you&rsquo;ve completed.</div>
            </div>
          </Link>
          <Link href="/review?mode=mistakes" className={card}>
            <IconX size={26} className="mt-0.5 text-bad" />
            <div>
              <div className="font-semibold">Fix mistakes {hydrated && mistakes > 0 ? `(${mistakes})` : ""}</div>
              <div className="text-sm text-muted">Retry exercises you got wrong. Correct ones leave the list.</div>
            </div>
          </Link>
          <Link href="/review?mode=code" className={card}>
            <IconTerminal size={26} className="mt-0.5 text-muted" />
            <div>
              <div className="font-semibold">Hands-on drill</div>
              <div className="text-sm text-muted">4 coding challenges, nothing else.</div>
            </div>
          </Link>
        </div>
      )}
      <section>
        <h2 className="mb-3 text-xl font-bold">Practise one language</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {COURSES.map((c) => {
            const n = c.units.flatMap((u) => u.lessons).filter((l) => p.lessons[l.id]).length;
            return n > 0 && hydrated ? (
              <Link key={c.lang} href={`/review?mode=mix&lang=${c.lang}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-line-strong">
                <LangMark lang={c.lang} size={30} />
                <span className="font-medium">{c.short === "M" ? "M" : c.name}</span>
              </Link>
            ) : (
              <div key={c.lang} className="flex items-center gap-3 rounded-xl border border-line p-3 opacity-50" title="Finish a lesson in this course first">
                <LangMark lang={c.lang} size={30} />
                <span className="font-medium">{c.short === "M" ? "M" : c.name}</span>
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <h2 className="mb-1 text-xl font-bold">Checkpoint exams</h2>
        <p className="mb-3 max-w-[60ch] text-sm text-muted">A timed test on the lessons you&rsquo;ve finished in a course, marked at the end, with the units to revisit. Opens after {EXAM_MIN_LESSONS} lessons. Pass mark {EXAM_PASS}%.</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {COURSES.map((c) => {
            const rec = hydrated ? p.exams?.[c.lang] : undefined;
            const finished = c.units.flatMap((u) => u.lessons).filter((l) => p.lessons[l.id]).length;
            if (!hydrated || finished < EXAM_MIN_LESSONS)
              return (
                <div key={c.lang} className="flex items-center gap-3 rounded-xl border border-line p-3 opacity-60" title={`Opens after ${EXAM_MIN_LESSONS} finished lessons`}>
                  <LangMark lang={c.lang} size={30} />
                  <span className="min-w-0 flex-1 font-medium">{c.short === "M" ? "M" : c.name}</span>
                  <span className="text-xs text-muted tabular-nums">{hydrated ? `${finished}/${EXAM_MIN_LESSONS}` : ""}</span>
                </div>
              );
            return (
              <Link key={c.lang} href={`/exam/${c.lang}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-line-strong">
                <LangMark lang={c.lang} size={30} />
                <span className="min-w-0 flex-1 font-medium">{c.short === "M" ? "M" : c.name}</span>
                {rec ? (
                  <span className={`text-sm font-semibold tabular-nums ${rec.best >= EXAM_PASS ? "text-good" : "text-muted"}`}>{rec.best}%</span>
                ) : (
                  <IconTrophy size={18} className="text-muted" />
                )}
              </Link>
            );
          })}
        </div>
      </section>
      <p className="flex items-center gap-2 text-sm text-muted">
        <IconHeart size={16} className="text-heart" /> Hearts refill one every 20 minutes. You can switch them off in Profile.
      </p>
    </div>
  );
}
