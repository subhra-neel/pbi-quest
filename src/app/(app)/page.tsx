"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { COURSES } from "@/content";
import { courseProgress } from "@/components/path-view";
import { LangMark } from "@/components/lang-mark";
import { CodeEditor } from "@/components/code-editor";
import { MatrixTable } from "@/components/result-view";
import { IconBolt, IconFlame, IconPractice } from "@/components/icons";
import { DailyCard } from "@/components/daily-card";
import { FlashcardsCard } from "@/components/flashcards-card";
import { mistakesInScope } from "@/lib/scope";
import { dueLessons, liveStreak, today, update, useHydrated, useProgress } from "@/lib/store";
import { LANG_META } from "@/lib/langs";
import { runDaxPure } from "@/lib/engines/pure";

export default function Home() {
  const p = useProgress();
  const hydrated = useHydrated();
  const isNew = hydrated && Object.keys(p.lessons).length === 0;

  const last = useMemo(() => {
    const entries = Object.entries(p.lessons).sort((a, b) => b[1].completedAt - a[1].completedAt);
    const lang = entries[0]?.[0].split("-")[0];
    return COURSES.find((c) => c.lang === lang) ?? COURSES[0];
  }, [p.lessons]);
  const lastProgress = courseProgress(last, p);
  const todayXp = p.activity[today()] ?? 0;
  const goal = p.settings.dailyGoal;
  const mistakes = mistakesInScope(p.mistakes, p.lessons).length;
  const due = hydrated ? dueLessons(p).length : 0;

  return (
    <div className="flex flex-col gap-10">
      {isNew ? (
        <Welcome />
      ) : (
        <section className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-line bg-surface p-6" style={{ boxShadow: "var(--shadow)" }}>
            <div className="mb-1 text-sm font-medium text-muted">{hydrated ? greeting(p.settings.name) : " "}</div>
            {lastProgress.next ? (
              <>
                <h1 className="mb-1 text-[1.9rem] font-bold">{lastProgress.next.title}</h1>
                <p className="mb-5 text-muted">
                  Next in {last.name} · lesson {lastProgress.done + 1} of {lastProgress.total}
                </p>
                <Link href={`/lesson/${lastProgress.next.id}`} className="inline-flex rounded-xl px-6 py-3 font-semibold text-on-accent shadow-[0_3px_0_rgba(0,0,0,.25)]" style={{ background: LANG_META[last.lang].color }}>
                  Continue lesson
                </Link>
              </>
            ) : (
              <>
                <h1 className="mb-1 text-[1.9rem] font-bold">You finished {last.name}</h1>
                <p className="mb-5 text-muted">Pick another course below, or keep it sharp with practice.</p>
                <Link href="/practice" className="inline-flex rounded-xl bg-ink px-6 py-3 font-semibold text-surface">
                  Practise
                </Link>
              </>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <GoalRing value={todayXp} goal={goal} />
            <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 font-semibold">
                <IconFlame size={22} className="text-[#f08c00]" />
                Streak
              </div>
              <div>
                <div className="font-display text-4xl font-bold tabular-nums">{hydrated ? liveStreak(p) : 0}</div>
                <div className="text-sm text-muted">day{liveStreak(p) === 1 ? "" : "s"} · {p.streak.freezes} freeze{p.streak.freezes === 1 ? "" : "s"} saved</div>
              </div>
              <WeekStrip activity={p.activity} />
            </div>
          </div>
        </section>
      )}

      {!isNew && <DailyCard />}

      {!isNew && <FlashcardsCard />}

      {!isNew && due > 0 && (
        <Link href="/review?mode=due" className="flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 hover:border-line-strong">
          <IconFlame size={26} className="text-[#f08c00]" />
          <div className="flex-1">
            <div className="font-semibold">
              {due} lesson{due === 1 ? "" : "s"} due for review
            </div>
            <div className="text-sm text-muted">A quick refresher on what you learned a while ago, so it sticks.</div>
          </div>
          <span className="text-sm font-semibold">Review</span>
        </Link>
      )}

      {!isNew && mistakes > 0 && (
        <Link href="/review?mode=mistakes" className="flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 hover:border-line-strong">
          <IconPractice size={26} className="text-muted" />
          <div className="flex-1">
            <div className="font-semibold">Fix {mistakes} past mistake{mistakes === 1 ? "" : "s"}</div>
            <div className="text-sm text-muted">A short session built from the exercises you got wrong. Earns a heart back.</div>
          </div>
          <span className="text-sm font-semibold">Start</span>
        </Link>
      )}

      <section>
        <h2 className="mb-4 text-xl font-bold">Courses</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {COURSES.map((c) => {
            const cp = courseProgress(c, p);
            const pct = hydrated ? (cp.done / cp.total) * 100 : 0;
            return (
              <Link key={c.lang} href={`/learn/${c.lang}`} className="group flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 hover:border-line-strong">
                <div className="flex items-center gap-3">
                  <LangMark lang={c.lang} size={38} />
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold">{c.name}</div>
                    <div className="text-[13px] text-muted">
                      {c.units.length} units · {cp.total} lessons
                    </div>
                  </div>
                </div>
                <p className="text-sm text-muted">{c.tagline}</p>
                <div className="mt-auto flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: LANG_META[c.lang].color }} />
                  </div>
                  <span className="text-xs font-medium tabular-nums text-muted">
                    {hydrated ? cp.done : 0}/{cp.total}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <QuickLink href="/projects" title="Projects" text="Business cases solved end to end across languages, then rebuilt in Power BI Desktop." />
        <QuickLink href="/playground" title="Playground" text="Write any DAX, M, SQL, Python or R against the practice model, or load your own CSV or Excel file." />
        <QuickLink href="/dataset" title="Dataset" text="Sales, stock, purchasing, budgets and cash — with downloads for Power BI Desktop." />
        <QuickLink href="/guide/dax" title="Handbook" text="Every concept and analogy from the courses, in one place." />
        <QuickLink href="/playbook" title="Analyst's playbook" text="From a business question to a slide: checklists and an insight builder for real work." />
      </section>
    </div>
  );
}

function greeting(name: string) {
  const h = new Date().getHours();
  const part = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name}` : part;
}

function QuickLink({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link href={href} className="rounded-xl border border-line bg-surface p-4 hover:border-line-strong">
      <div className="font-semibold">{title}</div>
      <div className="text-sm text-muted">{text}</div>
    </Link>
  );
}

function GoalRing({ value, goal }: { value: number; goal: number }) {
  const hydrated = useHydrated();
  const pct = hydrated ? Math.min(1, value / goal) : 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center gap-2 font-semibold">
        <IconBolt size={20} className="text-gold" />
        Daily goal
      </div>
      <div className="flex items-center gap-4">
        <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${value} of ${goal} XP today`}>
          <circle cx="42" cy="42" r={r} fill="none" stroke="var(--line)" strokeWidth="9" />
          <circle cx="42" cy="42" r={r} fill="none" stroke="var(--gold)" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 42 42)" style={{ transition: "stroke-dashoffset .6s" }} />
        </svg>
        <div>
          <div className="font-display text-2xl font-bold tabular-nums">{hydrated ? value : 0}</div>
          <div className="text-sm text-muted">of {goal} XP</div>
        </div>
      </div>
    </div>
  );
}

function WeekStrip({ activity }: { activity: Record<string, number> }) {
  const hydrated = useHydrated();
  if (!hydrated) return <div className="mt-3 h-[30px]" />;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { key: today(d), label: d.toLocaleDateString("en", { weekday: "narrow" }) };
  });
  return (
    <div className="mt-3 flex justify-between" aria-label="Last 7 days">
      {days.map((d) => (
        <div key={d.key} className="flex flex-col items-center gap-1">
          <span className={`h-2.5 w-2.5 rounded-full ${activity[d.key] ? "bg-[#f08c00]" : "bg-line"}`} title={`${d.key}: ${activity[d.key] ?? 0} XP`} />
          <span className="text-[10px] text-muted">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

const DEMO = "Total Sales = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])\nBike Share = DIVIDE(\n    CALCULATE([Total Sales], Product[Category] = \"Bikes\"),\n    [Total Sales])";

/** First visit: a live DAX sandbox is the hero — edit the measure, the matrix updates as you type. */
function Welcome() {
  const [src, setSrc] = useState(DEMO);
  const out = useMemo(() => runDaxPure(src, { dax: { mode: "measure", measures: measureNames(src), rows: ["Customer[Country]"] } }), [src]);
  const [goal, setGoal] = useState(30);
  return (
    <section className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
      <div className="flex flex-col gap-5 pt-2">
        <h1 className="text-[2.6rem] font-extrabold leading-[1.05] sm:text-[3.2rem]">Learn the languages behind Power BI by writing them.</h1>
        <p className="max-w-[52ch] text-[17px] text-muted">
          Short daily lessons in DAX, Power Query M, SQL, Python and R. Every idea comes with an everyday analogy, and every lesson ends with code you run against a real model — right here in the browser.
        </p>
        <div>
          <div className="mb-2 text-sm font-semibold">Daily goal</div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Daily goal">
            {[
              [15, "Casual"],
              [30, "Regular"],
              [50, "Serious"],
              [80, "Intense"],
            ].map(([xp, label]) => (
              <button key={xp} type="button" role="radio" aria-checked={goal === xp} onClick={() => setGoal(xp as number)} className={`rounded-lg border-2 px-3 py-1.5 text-sm font-medium ${goal === xp ? "border-ink bg-surface" : "border-line text-muted"}`}>
                {label} · {xp} XP
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/lesson/dax-u1-l1" onClick={() => update((p) => ({ ...p, settings: { ...p.settings, dailyGoal: goal } }))} className="rounded-xl px-6 py-3 font-semibold text-on-accent shadow-[0_3px_0_rgba(0,0,0,.25)]" style={{ background: LANG_META.dax.color }}>
            Start with DAX
          </Link>
          <Link href="/learn/m" onClick={() => update((p) => ({ ...p, settings: { ...p.settings, dailyGoal: goal } }))} className="rounded-xl border-2 border-line bg-surface px-5 py-3 font-semibold">
            Choose another language
          </Link>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4" style={{ boxShadow: "var(--shadow)" }}>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-semibold">Try it: edit the measures</span>
          <span className="text-muted">Matrix by Customer[Country]</span>
        </div>
        <CodeEditor lang="dax" value={src} onChange={setSrc} minHeight={110} ariaLabel="Demo DAX measures" />
        <div className="mt-3">{out.ok && out.table ? <MatrixTable table={out.table} caption="Demo result" /> : <div role="alert" className="rounded-lg bg-bad-soft px-3 py-2 font-mono text-[13px] text-bad">{out.error}</div>}</div>
        <p className="mt-2 text-xs text-muted">Try changing &quot;Bikes&quot; to &quot;Clothing&quot;, or add a new line: Orders = COUNTROWS(Sales)</p>
      </div>
    </section>
  );
}

function measureNames(src: string): string[] {
  return src
    .split("\n")
    .map((l) => l.match(/^([A-Za-z][\w %]*?)\s*:?=(?!=)/)?.[1]?.trim())
    .filter((x): x is string => !!x && !/^(VAR|RETURN)$/i.test(x));
}
