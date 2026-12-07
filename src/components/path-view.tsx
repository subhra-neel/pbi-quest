"use client";
import Link from "next/link";
import type { Course } from "@/content/types";
import { useHydrated, useProgress, type Progress } from "@/lib/store";
import { LANG_META } from "@/lib/langs";
import { IconCheck, IconLock, IconPlay, IconTable, IconTrophy } from "./icons";
import { LangMark } from "./lang-mark";

export function lessonStates(course: Course, p: Progress) {
  const flat = course.units.flatMap((u) => u.lessons);
  const done = (id: string) => !!p.lessons[id];
  const firstOpen = flat.findIndex((l) => !done(l.id));
  return flat.map((l, i) => {
    const completed = done(l.id);
    const unlocked = p.settings.unlockAll || completed || i === 0 || done(flat[i - 1].id) || i === firstOpen;
    return { id: l.id, completed, unlocked, current: i === firstOpen };
  });
}

export function courseProgress(course: Course, p: Progress) {
  const flat = course.units.flatMap((u) => u.lessons);
  const done = flat.filter((l) => p.lessons[l.id]).length;
  const next = flat.find((l) => !p.lessons[l.id]);
  return { done, total: flat.length, next };
}

export function PathView({ course }: { course: Course }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const states = new Map(lessonStates(course, p).map((s) => [s.id, s]));
  const meta = LANG_META[course.lang];
  const { done, total } = courseProgress(course, p);

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end gap-4">
        <LangMark lang={course.lang} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[2.1rem] font-bold">{course.name}</h1>
          <p className="max-w-[60ch] text-muted">{course.tagline}</p>
        </div>
        <div className="text-right text-sm">
          <div className="font-display text-2xl font-bold tabular-nums">
            {hydrated ? done : 0}
            <span className="text-muted">/{total}</span>
          </div>
          <div className="text-muted">lessons done</div>
        </div>
      </div>
      <p className="mb-4 max-w-[70ch] rounded-lg border border-line bg-surface px-4 py-2.5 text-sm text-muted">
        <span className="font-semibold text-ink">Where this lives in Power BI: </span>
        {course.where}
      </p>
      <Link href={`/exam/${course.lang}`} className="mb-8 flex max-w-[70ch] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border-2 border-line bg-surface px-4 py-3 hover:border-line-strong">
        <IconTrophy size={22} className="text-gold" />
        <span className="font-semibold">Checkpoint exam</span>
        <span className="min-w-0 flex-1 text-sm text-muted">20 minutes on the lessons you’ve finished, shows what to revisit.</span>
        {hydrated && p.exams?.[course.lang] && <span className="text-sm font-semibold tabular-nums">Best {p.exams[course.lang].best}%</span>}
      </Link>
      <p className="-mt-5 mb-8 flex max-w-[70ch] flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href={`/guide/${course.lang}`} className="underline underline-offset-2">
          {course.name} handbook
        </Link>
        <Link href={`/errors/${course.lang}`} className="underline underline-offset-2">
          Common {course.name} errors and fixes
        </Link>
      </p>

      <ol className="relative flex flex-col" aria-label={`${course.name} units`}>
        {course.units.map((u, ui) => {
          const unitDone = u.lessons.every((l) => states.get(l.id)?.completed);
          const offset = ui % 2 === 0 ? "md:mr-[18%]" : "md:ml-[18%]";
          return (
            <li key={u.id} className="flex flex-col">
              {ui > 0 && <Relationship flip={ui % 2 === 0} color={meta.color} active={!!states.get(u.lessons[0].id)?.unlocked} />}
              <section className={`overflow-hidden rounded-xl border bg-surface ${offset}`} style={{ borderColor: unitDone ? meta.color : "var(--line)", boxShadow: "var(--shadow)" }} aria-labelledby={`${u.id}-title`}>
                <header className="flex items-center gap-3 border-b border-line px-4 py-3" style={{ background: meta.soft }}>
                  <IconTable size={18} style={{ color: meta.ink }} />
                  <div className="min-w-0 flex-1">
                    <h2 id={`${u.id}-title`} className="truncate text-[1.12rem] font-bold" style={{ color: meta.ink }}>
                      {u.title}
                    </h2>
                    <p className="truncate text-[13px]" style={{ color: meta.ink }}>
                      Unit {ui + 1} · {u.summary}
                    </p>
                  </div>
                  {unitDone && hydrated && (
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-on-accent" style={{ background: meta.color }} role="img" aria-label="Unit complete">
                      <IconCheck size={16} />
                    </span>
                  )}
                </header>
                <ul>
                  {u.lessons.map((l) => {
                    const s = states.get(l.id)!;
                    const codeCount = l.exercises.filter((e) => e.type === "code").length;
                    const inner = (
                      <>
                        <span
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2"
                          style={
                            s.completed && hydrated
                              ? { background: meta.color, borderColor: meta.color, color: "var(--on-accent)" }
                              : s.current && hydrated
                                ? { borderColor: meta.color, color: meta.color }
                                : { borderColor: "var(--line)", color: "var(--muted)" }
                          }
                        >
                          {s.completed && hydrated ? <IconCheck size={16} /> : s.unlocked ? <IconPlay size={12} /> : <IconLock size={15} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate font-medium ${s.unlocked ? "" : "text-muted"}`}>{l.title}</span>
                          <span className="block text-[12.5px] text-muted">
                            {l.exercises.length} steps · {codeCount} hands-on
                          </span>
                        </span>
                        {s.current && hydrated && (
                          <span className="rounded-lg px-3 py-1.5 text-sm font-semibold text-on-accent" style={{ background: meta.color }}>
                            {done === 0 ? "Start" : "Continue"}
                          </span>
                        )}
                        {s.completed && hydrated && <span className="text-sm font-medium text-muted">Review</span>}
                      </>
                    );
                    return (
                      <li key={l.id} className="border-b border-line last:border-0">
                        {s.unlocked ? (
                          <Link href={`/lesson/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunk">
                            {inner}
                          </Link>
                        ) : (
                          <div className="flex items-center gap-3 px-4 py-3" aria-disabled>
                            {inner}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </li>
          );
        })}
      </ol>
      <p className="mt-10 text-center text-sm text-muted">
        Already know some of this? Turn on <Link href="/profile" className="underline">Unlock all lessons</Link> to jump ahead.
      </p>
    </div>
  );
}

/** The one-to-many relationship line joining two unit "tables". */
function Relationship({ flip, color, active }: { flip: boolean; color: string; active: boolean }) {
  const stroke = active ? color : "var(--line-strong)";
  return (
    <div className="relative h-14" aria-hidden>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 56" preserveAspectRatio="none">
        <path d={flip ? "M 59 0 C 59 28, 41 28, 41 56" : "M 41 0 C 41 28, 59 28, 59 56"} fill="none" stroke={stroke} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeDasharray={active ? undefined : "5 5"} className="hidden md:block" />
        <path d="M 50 0 L 50 56" fill="none" stroke={stroke} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeDasharray={active ? undefined : "5 5"} className="md:hidden" />
      </svg>
      <span className={`absolute top-1 font-mono text-xs font-bold ${flip ? "left-[calc(50%+8px)] md:left-[calc(59%+8px)]" : "left-[calc(50%+8px)] md:left-[calc(41%+8px)]"}`} style={{ color: stroke }}>
        1
      </span>
      <span className={`absolute bottom-1 font-mono text-sm font-bold ${flip ? "left-[calc(50%+8px)] md:left-[calc(41%+8px)]" : "left-[calc(50%+8px)] md:left-[calc(59%+8px)]"}`} style={{ color: stroke }}>
        ✱
      </span>
    </div>
  );
}
