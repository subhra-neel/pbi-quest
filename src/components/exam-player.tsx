"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Course, ExerciseWithId, Unit } from "@/content/types";
import { Exercise, seededShuffle, type CheckOutcome } from "./exercises";
import { IconBolt, IconTrophy, IconX } from "./icons";
import { inline } from "./markdown";
import { LangMark } from "./lang-mark";
import { LANG_META } from "@/lib/langs";
import { completeExam, EXAM_PASS, useHydrated, useProgress, type Reward } from "@/lib/store";
import { warmUp } from "@/lib/engines/run";

const MINUTES = 20;
const QUIZ_MAX = 12;
const quizTypes = new Set(["mcq", "fill", "arrange", "match"]);

type Answer = { id: string; correct: boolean; message?: string; skipped?: boolean };
type Scope = "all" | "started";

const unitIdOf = (exId: string) => exId.split("-").slice(0, 2).join("-");
const lessonIdOf = (exId: string) => exId.split("-").slice(0, 3).join("-");

function buildExam(course: Course, units: Unit[], seed: string): ExerciseWithId[] {
  const quiz: ExerciseWithId[] = [];
  for (const u of seededShuffle(units, seed + "u")) {
    const pool = u.lessons.flatMap((l) => l.exercises.filter((e) => quizTypes.has(e.type)));
    if (pool.length) quiz.push(seededShuffle(pool, seed + u.id)[0]);
  }
  const codeCount = course.lang === "python" || course.lang === "r" ? 2 : 3;
  const codePool = units.flatMap((u) => u.lessons.flatMap((l) => l.exercises.filter((e) => e.type === "code")));
  const code: ExerciseWithId[] = [];
  const usedUnits = new Set<string>();
  for (const e of seededShuffle(codePool, seed + "c")) {
    if (code.length >= codeCount) break;
    if (usedUnits.has(unitIdOf(e.id))) continue;
    usedUnits.add(unitIdOf(e.id));
    code.push(e);
  }
  // Quiz questions first (mixed order), hands-on challenges at the end.
  return [...seededShuffle(quiz.slice(0, QUIZ_MAX), seed + "q"), ...code];
}

export function ExamPlayer({ course }: { course: Course }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const [phase, setPhase] = useState<"intro" | "running" | "done">("intro");
  const [scope, setScope] = useState<Scope>("all");
  const [questions, setQuestions] = useState<ExerciseWithId[]>([]);
  const [pos, setPos] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [canCheck, setCanCheck] = useState(false);
  const checkRef = useRef<(() => Promise<CheckOutcome> | CheckOutcome) | null>(null);
  const [result, setResult] = useState<(Reward & { score: number; bestBefore: number | null }) | null>(null);
  const meta = LANG_META[course.lang];
  const record = hydrated ? p.exams?.[course.lang] : undefined;

  const startedUnits = useMemo(() => course.units.filter((u) => u.lessons.some((l) => p.lessons[l.id])), [course, p.lessons]);

  const setCheck = useCallback((fn: (() => Promise<CheckOutcome> | CheckOutcome) | null) => {
    checkRef.current = fn;
    setCanCheck(!!fn);
  }, []);

  const start = () => {
    const units = scope === "started" && startedUnits.length ? startedUnits : course.units;
    const qs = buildExam(course, units, String(Date.now()));
    setQuestions(qs);
    setAnswers([]);
    setPos(0);
    setResult(null);
    const t = Date.now();
    setNow(t);
    setDeadline(t + MINUTES * 60_000);
    setPhase("running");
    // Start loading the engine (and any packages) now, so the coding questions are ready.
    const firstCode = qs.find((q): q is Extract<ExerciseWithId, { type: "code" }> => q.type === "code");
    if (firstCode) warmUp(course.lang, firstCode.solution).catch(() => {});
    window.scrollTo({ top: 0 });
  };

  const finish = useCallback(
    (final: Answer[]) => {
      const all = questions.map((q) => final.find((a) => a.id === q.id) ?? { id: q.id, correct: false, skipped: true });
      setAnswers(all);
      const correct = all.filter((a) => a.correct).length;
      const codeSolved = all.filter((a) => a.correct && questions.find((q) => q.id === a.id)?.type === "code").length;
      setResult(completeExam(course.lang, correct, all.length, codeSolved));
      setPhase("done");
      window.scrollTo({ top: 0 });
    },
    [questions, course.lang],
  );

  // Countdown; when time's up, whatever has been answered is marked.
  const onTimeUp = useRef<() => void>(() => {});
  useEffect(() => {
    onTimeUp.current = () => finish(answers);
  }, [finish, answers]);
  useEffect(() => {
    if (phase !== "running") return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= deadline) {
        window.clearInterval(id);
        onTimeUp.current();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, deadline]);
  const left = Math.max(0, deadline - now);

  const next = (a: Answer) => {
    const all = [...answers, a];
    setAnswers(all);
    setCanCheck(false);
    checkRef.current = null;
    if (pos + 1 >= questions.length) finish(all);
    else {
      setPos(pos + 1);
      window.scrollTo({ top: 0 });
    }
  };

  const submit = async () => {
    if (!checkRef.current || busy) return;
    setBusy(true);
    const res = await checkRef.current();
    setBusy(false);
    next({ id: questions[pos].id, correct: res.correct && !res.revealed, message: res.revealed ? "You looked at the solution." : res.message });
  };

  // ------------------------------------------------------------------ intro
  if (phase === "intro") {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col justify-center gap-6 px-4 py-10">
        <Link href={`/learn/${course.lang}`} className="self-start text-sm text-muted underline-offset-2 hover:underline">
          Back to {course.name}
        </Link>
        <div className="flex items-center gap-4">
          <LangMark lang={course.lang} size={52} />
          <div>
            <h1 className="text-[2rem] font-bold leading-tight">{course.name} checkpoint</h1>
            <p className="text-muted">One question from each unit plus hands-on challenges.</p>
          </div>
        </div>
        <ul className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-5 text-[15px]">
          <li>Up to {QUIZ_MAX} quick questions and {course.lang === "python" || course.lang === "r" ? 2 : 3} coding challenges, {MINUTES} minutes.</li>
          <li>No feedback until the end, and no hearts to lose. Each question gets one submission.</li>
          <li>Pass mark {EXAM_PASS}%. Your results show which units to revisit.</li>
        </ul>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Cover</legend>
          {(
            [
              ["all", `The whole course (${course.units.length} units)`],
              ["started", startedUnits.length ? `Units I've started (${startedUnits.length})` : "Units I've started (none yet)"],
            ] as [Scope, string][]
          ).map(([v, label]) => (
            <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-lg border-2 px-4 py-2.5 ${scope === v ? "border-ink bg-surface" : "border-line"} ${v === "started" && !startedUnits.length ? "pointer-events-none opacity-50" : ""}`}>
              <input type="radio" name="scope" value={v} checked={scope === v} onChange={() => setScope(v)} disabled={v === "started" && !startedUnits.length} />
              {label}
            </label>
          ))}
        </fieldset>
        {record && (
          <p className="text-sm text-muted">
            Best score {record.best}% · last {record.last}% · {record.attempts} attempt{record.attempts === 1 ? "" : "s"}
          </p>
        )}
        <button type="button" onClick={start} className="rounded-xl px-6 py-3.5 text-lg font-semibold text-white shadow-[0_3px_0_rgba(0,0,0,.25)]" style={{ background: meta.color }}>
          Start the exam
        </button>
      </div>
    );
  }

  // ------------------------------------------------------------------ results
  if (phase === "done" && result) {
    const byUnit = course.units
      .map((u) => {
        const qs = answers.filter((a) => unitIdOf(a.id) === u.id);
        return { u, total: qs.length, correct: qs.filter((a) => a.correct).length };
      })
      .filter((x) => x.total > 0);
    const missed = answers.filter((a) => !a.correct);
    const passed = result.score >= EXAM_PASS;
    return (
      <div className="mx-auto flex max-w-[760px] flex-col gap-7 px-4 py-10">
        <div className="flex flex-wrap items-center gap-5">
          <div className={`grid h-24 w-24 place-items-center rounded-full font-display text-3xl font-bold text-white ${passed ? "bg-good" : "bg-bad"}`}>{result.score}%</div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[1.9rem] font-bold leading-tight">{passed ? "Checkpoint passed" : "Not there yet"}</h1>
            <p className="text-muted">
              {answers.filter((a) => a.correct).length} of {answers.length} correct · pass mark {EXAM_PASS}%
              {result.bestBefore !== null && result.score > result.bestBefore ? ` · new best (was ${result.bestBefore}%)` : ""}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
              <IconBolt size={16} className="text-gold" /> +{result.xp} XP
              {result.newAchievements.includes("exam-pass") && (
                <span className="ml-2 flex items-center gap-1">
                  <IconTrophy size={16} className="text-gold" /> Checkpoint passed
                </span>
              )}
            </p>
          </div>
        </div>

        <section>
          <h2 className="mb-3 text-xl font-bold">By unit</h2>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {byUnit.map(({ u, total, correct }) => (
              <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 font-medium">{u.title}</span>
                <span className={`tabular-nums font-semibold ${correct === total ? "text-good" : "text-bad"}`}>
                  {correct}/{total}
                </span>
                {correct < total && (
                  <Link href={`/lesson/${u.lessons[0].id}`} className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold hover:border-line-strong">
                    Revisit unit
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>

        {missed.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">What you missed</h2>
            <ol className="flex flex-col gap-3">
              {missed.map((a) => {
                const q = questions.find((x) => x.id === a.id)!;
                const explain = "explain" in q && q.explain ? q.explain : undefined;
                return (
                  <li key={a.id} className="rounded-xl border border-line bg-surface p-4 text-[14.5px]">
                    <div className="mb-1 flex items-center gap-2 font-semibold">
                      <IconX size={16} className="shrink-0 text-bad" />
                      <span className="min-w-0">{inline(("prompt" in q ? q.prompt : q.title).split("\n")[0])}</span>
                    </div>
                    {q.type === "fill" && <p className="mb-1 font-mono text-[13px]">{q.template}</p>}
                    {a.skipped && <p className="text-muted">Not answered.</p>}
                    {!a.skipped && a.message && a.message !== explain && <p className="whitespace-pre-wrap text-muted">{inline(a.message)}</p>}
                    {explain && <p className="mt-1">{inline(explain)}</p>}
                    {q.type === "fill" && <p className="mt-1 text-muted">Answer: {q.answers.map((x) => x[0]).join(", ")}</p>}
                    {q.type === "mcq" && <p className="mt-1 text-muted">Answer: {inline(q.options[q.answer])}</p>}
                    <Link href={`/lesson/${lessonIdOf(a.id)}`} className="mt-2 inline-block text-sm font-semibold underline underline-offset-2">
                      Open the lesson
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPhase("intro")} className="rounded-xl px-5 py-3 font-semibold text-white" style={{ background: meta.color }}>
            Take another exam
          </button>
          <Link href={`/learn/${course.lang}`} className="rounded-xl border-2 border-line px-5 py-3 font-semibold">
            Back to {course.name}
          </Link>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------ running
  const q = questions[pos];
  const mins = Math.floor(left / 60000);
  const secs = Math.floor((left % 60000) / 1000);
  const isCode = q?.type === "code";
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1100px] items-center gap-4 px-4 py-3">
          <button type="button" onClick={() => finish(answers)} className="rounded-lg px-2 py-1 text-sm font-semibold text-muted hover:bg-sunk hover:text-ink">
            Finish now
          </button>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pos} aria-valuemin={0} aria-valuemax={questions.length} aria-label="Exam progress">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(pos / questions.length) * 100}%`, background: meta.color }} />
          </div>
          <span className={`font-mono text-sm font-semibold tabular-nums ${left < 120_000 ? "text-bad" : ""}`} aria-label="Time left">
            {mins}:{String(secs).padStart(2, "0")}
          </span>
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 px-4 pb-40 pt-6 ${isCode ? "max-w-[1100px]" : "max-w-[720px]"}`}>
        <div className="mb-4 text-sm text-muted">
          Question {pos + 1} of {questions.length} · {course.units.find((u) => u.id === unitIdOf(q.id))?.title}
        </div>
        <Exercise key={q.id} lang={course.lang} ex={q} locked={false} setCheck={setCheck} />
      </main>
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-surface">
        <div className="mx-auto flex max-w-[1100px] items-center justify-end gap-2 px-4 py-4">
          <span className="mr-auto hidden text-sm text-muted sm:block">Answers are marked at the end.</span>
          <button type="button" onClick={() => next({ id: q.id, correct: false, skipped: true })} className="rounded-xl border-2 border-line px-5 py-3 font-semibold">
            Skip
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!canCheck || busy}
            className="min-w-[160px] rounded-xl px-6 py-3 font-semibold text-white shadow-[0_3px_0_rgba(0,0,0,.25)] disabled:opacity-40"
            style={{ background: meta.color }}
          >
            {busy ? "Checking…" : pos + 1 === questions.length ? "Submit and finish" : "Submit answer"}
          </button>
        </div>
      </footer>
    </div>
  );
}
