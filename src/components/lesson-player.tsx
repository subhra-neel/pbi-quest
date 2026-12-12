"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExerciseWithId } from "@/content/types";
import type { Lang } from "@/lib/engines/types";
import { Exercise, type CheckOutcome } from "./exercises";
import { IconBolt, IconCards, IconCheck, IconFlame, IconHeart, IconNotes, IconTrophy, IconX } from "./icons";
import { ACHIEVEMENTS, clearMistake, completeLesson, loseHeart, recordMistake, refillHearts, nextHeartIn, useHydrated, useProgress, type Reward } from "@/lib/store";
import { LANG_META } from "@/lib/langs";
import { inline } from "./markdown";
import { FeedbackDetails } from "./feedback-view";
import { dropRequeued, requeueMissed } from "@/lib/session-queue";
import { findExercise } from "@/content";
import { warmUp } from "@/lib/engines/run";
import { LeaveDialog, LessonNotes } from "./lesson-notes";

type Concept = Extract<ExerciseWithId, { type: "concept" }>;

type Phase = "answering" | "checking" | "correct" | "wrong";

export function LessonPlayer({
  lang,
  lessonId,
  title,
  exercises,
  practice = false,
  backHref,
  nextHref,
  label,
  onComplete,
}: {
  lang: Lang;
  lessonId: string;
  title: string;
  exercises: ExerciseWithId[];
  practice?: boolean;
  backHref: string;
  nextHref?: string;
  /** Header label; defaults to the course language (or "Practice"). */
  label?: string;
  /** Called once when the session finishes (e.g. to reschedule reviewed lessons), with the first-try score. */
  onComplete?: (score: { correct: number; total: number }) => void;
}) {
  const progress = useProgress();
  const hydrated = useHydrated();
  const [queue, setQueue] = useState<number[]>(() => exercises.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<Phase>("answering");
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [solved, setSolved] = useState(0);
  const [reward, setReward] = useState<Reward | null>(null);
  const [attempt, setAttempt] = useState(0);
  const checkRef = useRef<(() => Promise<CheckOutcome> | CheckOutcome) | null>(null);
  const [canCheck, setCanCheck] = useState(false);
  const failedOnce = useRef(new Set<string>());
  /** Exercises already sent to the back of the queue; each returns at most once, so a lesson always ends. */
  const requeued = useRef(new Set<string>());
  const [correctIds, setCorrectIds] = useState<string[]>([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const router = useRouter();

  // Start the Python / R / SQL engines as soon as the lesson opens, so they are
  // ready by the time you reach the hands-on step instead of loading then.
  useEffect(() => {
    const byLang = new Map<Lang, string[]>();
    for (const e of exercises) {
      if (e.type !== "code") continue;
      const l = langOf(e.id, lang);
      if (l === "python" || l === "r" || l === "sql") byLang.set(l, [...(byLang.get(l) ?? []), e.solution]);
    }
    if (!byLang.size) return;
    const t = window.setTimeout(() => {
      for (const [l, code] of byLang) warmUp(l, code.join("\n")).catch(() => {});
    }, 800);
    return () => window.clearTimeout(t);
  }, [exercises, lang]);

  const setCheck = useCallback((fn: (() => Promise<CheckOutcome> | CheckOutcome) | null) => {
    checkRef.current = fn;
    setCanCheck(!!fn);
  }, []);

  const current = exercises[queue[pos]];
  const notes = useMemo(() => notesFor(current, lessonId), [current, lessonId]);
  const hearts = refillHearts(progress).hearts.count;
  const heartsOn = progress.settings.hearts && !practice;
  const outOfHearts = hydrated && heartsOn && hearts <= 0 && phase !== "wrong";
  const total = exercises.length;
  const pct = Math.min(100, (correctIds.length / total) * 100);

  const goNext = useCallback(() => {
    if (pos + 1 >= queue.length) {
      setReward(completeLesson({ lessonId, mistakes, codeSolved: solved, practice }));
      const scored = exercises.filter((e) => e.type !== "concept").length;
      onComplete?.({ correct: scored - failedOnce.current.size, total: scored });
      return;
    }
    setPos(pos + 1);
    setPhase("answering");
    setOutcome(null);
    setAttempt((a) => a + 1);
    window.scrollTo({ top: 0 });
  }, [pos, queue.length, lessonId, mistakes, solved, practice, onComplete, exercises]);

  const check = useCallback(async () => {
    if (!checkRef.current || phase !== "answering") return;
    setPhase("checking");
    const res = await checkRef.current();
    const isConcept = current.type === "concept";
    if (isConcept) {
      setCorrectIds((ids) => (ids.includes(current.id) ? ids : [...ids, current.id]));
      goNext();
      return;
    }
    setOutcome(res);
    if (res.correct) {
      if (current.type === "code" && res.solvedCode) setSolved((s) => s + 1);
      if (res.revealed) {
        // The solution was shown: no credit, and it goes to Fix mistakes and the
        // spaced review, but the learner moves on rather than being asked again.
        setMistakes((m) => m + 1);
        recordMistake(current.id);
        failedOnce.current.add(current.id);
      } else if (practice) clearMistake(current.id);
      setCorrectIds((ids) => (ids.includes(current.id) ? ids : [...ids, current.id]));
      setPhase("correct");
    } else {
      setPhase("wrong");
      setMistakes((m) => m + 1);
      recordMistake(current.id);
      failedOnce.current.add(current.id);
      if (heartsOn) loseHeart();
      // Duolingo-style: a missed item comes back at the end, but only once.
      setQueue((q) => requeueMissed(q, pos, current.id, requeued.current));
    }
  }, [phase, current, heartsOn, practice, pos, goNext]);

  const advance = useCallback(() => {
    if (phase !== "correct" && phase !== "wrong") return;
    goNext();
  }, [phase, goNext]);

  // Code challenges allow another try without moving on. They're redoing it now,
  // so drop the copy that was queued for the end (if one was added).
  const retry = () => {
    setQueue((q) => dropRequeued(q, pos));
    setPhase("answering");
    setOutcome(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (notesOpen || leaveAsk) return;
      const tgt = e.target as HTMLElement | null;
      const typing = !!tgt?.closest(".cm-editor") || tgt?.tagName === "TEXTAREA" || tgt?.tagName === "INPUT";
      if ((e.key === "n" || e.key === "N") && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && notes.length) {
        e.preventDefault();
        setNotesOpen(true);
        return;
      }
      if (e.key !== "Enter" || e.shiftKey || e.metaKey || e.ctrlKey) return;
      if (tgt?.closest(".cm-editor") || tgt?.tagName === "TEXTAREA") return;
      if (tgt?.tagName === "BUTTON" && phase === "answering") return;
      e.preventDefault();
      if (phase === "answering") check();
      else advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, check, advance, notesOpen, leaveAsk, notes.length]);

  if (reward)
    return (
      <Complete
        reward={reward}
        lang={lang}
        title={title}
        mistakes={mistakes}
        backHref={backHref}
        nextHref={nextHref}
        practice={practice}
        lessonId={lessonId}
        concepts={practice ? [] : exercises.filter((e): e is Concept => e.type === "concept")}
      />
    );

  const started = pos > 0 || phase !== "answering";

  const accent = LANG_META[lang].color;
  const isCode = current?.type === "code";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1100px] items-center gap-4 px-4 py-3">
          <Link
            href={backHref}
            aria-label="Leave lesson"
            onClick={(e) => {
              if (!started) return;
              e.preventDefault();
              setLeaveAsk(true);
            }}
            className="rounded-lg p-1.5 text-muted hover:bg-sunk hover:text-ink"
          >
            <IconX size={22} />
          </Link>
          <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Lesson progress">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: accent }} />
          </div>
          {notes.length > 0 && (
            <button
              type="button"
              onClick={() => setNotesOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm font-semibold text-muted hover:border-line-strong hover:text-ink"
              aria-label={`Notes: ${notes.length} concept card${notes.length === 1 ? "" : "s"} from this lesson (N)`}
              title="Re-read this lesson's ideas (N)"
            >
              <IconNotes size={17} />
              <span className="hidden sm:inline">Notes</span>
              <kbd className="hidden rounded border border-line px-1 text-[10px] font-medium sm:inline">N</kbd>
            </button>
          )}
          {heartsOn && (
            <span className="flex items-center gap-1.5 font-semibold tabular-nums" aria-label={`${hearts} hearts`}>
              <IconHeart size={22} className="text-heart" />
              {hydrated ? hearts : "–"}
            </span>
          )}
        </div>
      </header>

      <main className={`mx-auto w-full flex-1 px-4 pb-48 pt-6 ${isCode ? "max-w-[1100px]" : "max-w-[720px]"}`}>
        <div className="mb-4 text-sm text-muted">
          {label ?? (practice ? "Practice" : LANG_META[lang].label)} · {title}
        </div>
        {outOfHearts ? (
          <OutOfHearts backHref={backHref} />
        ) : current ? (
          <div key={`${current.id}-${attempt}`} className={phase === "wrong" && current.type !== "code" ? "" : ""}>
            <Exercise lang={langOf(current.id, lang)} ex={current} locked={phase === "correct" || phase === "wrong"} setCheck={setCheck} />
          </div>
        ) : null}
      </main>

      {!outOfHearts && current && (
        <footer
          className={`fixed inset-x-0 bottom-0 z-30 border-t-2 ${phase === "correct" ? "border-good/30 bg-good-soft" : phase === "wrong" ? "border-bad/30 bg-bad-soft" : "border-line bg-surface"}`}
          aria-live="polite"
        >
          <div className="mx-auto flex max-w-[1100px] flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              {phase === "correct" && current.type !== "concept" && (
                <div className="flex gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-good text-on-accent">
                    <IconCheck size={20} />
                  </span>
                  <div>
                    <div className="font-display text-lg font-bold text-good">{outcome?.revealed ? "Solution shown" : pickPraise(current.id)}</div>
                    {outcome?.message && <p className="max-w-[70ch] text-[14.5px] prose-lite">{inline(outcome.message)}</p>}
                    {outcome?.modelAnswer && (
                      <details className="mt-1.5 max-w-[70ch] text-[14px]">
                        <summary className="cursor-pointer font-semibold">Compare with the model answer</summary>
                        <p className="mt-1 text-muted">Yours works too. Here&rsquo;s another way to write it, which can be worth knowing:</p>
                        <pre tabIndex={0} className="mt-1.5 max-h-56 overflow-auto rounded-lg border border-line bg-code-bg px-3 py-2 font-mono text-[12.5px] leading-relaxed">{outcome.modelAnswer}</pre>
                      </details>
                    )}
                  </div>
                </div>
              )}
              {phase === "wrong" && (
                <div className="flex gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-bad text-on-accent">
                    <IconX size={20} />
                  </span>
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold text-bad">{current.type === "code" ? "Not yet" : "Not quite"}</div>
                    {outcome?.message && <p className="max-w-[70ch] whitespace-pre-wrap text-[14.5px] prose-lite">{inline(outcome.message)}</p>}
                    <FeedbackDetails details={outcome?.details} tips={outcome?.tips} glossaryHref={outcome?.glossaryHref} className="mt-1.5" />
                  </div>
                </div>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              {phase === "wrong" && current.type === "code" && (
                <button type="button" onClick={retry} className="rounded-xl border-2 border-ink bg-surface px-5 py-3 font-semibold">
                  Try again
                </button>
              )}
              {phase === "answering" || phase === "checking" ? (
                <button
                  type="button"
                  onClick={check}
                  disabled={!canCheck || phase === "checking"}
                  className="min-w-[150px] rounded-xl px-6 py-3 font-semibold text-on-accent shadow-[0_3px_0_rgba(0,0,0,.25)] transition-opacity disabled:opacity-40"
                  style={{ background: current.type === "concept" ? "var(--ink)" : accent }}
                >
                  {phase === "checking" ? "Checking…" : current.type === "concept" ? "Got it" : "Check"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={advance}
                  autoFocus
                  className={`min-w-[150px] rounded-xl px-6 py-3 font-semibold text-on-accent shadow-[0_3px_0_rgba(0,0,0,.25)] ${phase === "correct" ? "bg-good" : "bg-bad"}`}
                >
                  {phase === "wrong" && current.type === "code" ? "Skip for now" : "Continue"}
                </button>
              )}
            </div>
          </div>
        </footer>
      )}
      <LessonNotes open={notesOpen} onClose={() => setNotesOpen(false)} concepts={notes} lang={current ? langOf(current.id, lang) : lang} lessonTitle={notesTitle(current, title)} />
      {leaveAsk && <LeaveDialog onStay={() => setLeaveAsk(false)} onLeave={() => router.push(backHref)} />}
    </div>
  );
}

/**
 * Concept cards to show in Notes: the ones from the lesson the current exercise
 * comes from. Inside that lesson, only the ones you've reached (no spoilers);
 * in a review session, all of them.
 */
function notesFor(current: ExerciseWithId | undefined, playingLessonId: string): Concept[] {
  if (!current) return [];
  const hit = findExercise(current.id);
  if (!hit) return [];
  const list = hit.lesson.exercises;
  const upTo = hit.lesson.id === playingLessonId ? list.findIndex((e) => e.id === current.id) : list.length - 1;
  return list.slice(0, upTo + 1).filter((e): e is Concept => e.type === "concept");
}

function notesTitle(current: ExerciseWithId | undefined, fallback: string): string {
  return (current && findExercise(current.id)?.lesson.title) || fallback;
}

function langOf(id: string, fallback: Lang): Lang {
  const l = id.split("-")[0];
  return (["dax", "m", "sql", "python", "r"].includes(l) ? l : fallback) as Lang;
}

const PRAISE = ["Correct", "Nice work", "Exactly", "That's it", "Spot on", "Well done"];
function pickPraise(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return PRAISE[Math.abs(h) % PRAISE.length];
}

function OutOfHearts({ backHref }: { backHref: string }) {
  const p = useProgress();
  const ms = nextHeartIn(p);
  const mins = ms === null ? 0 : Math.ceil(ms / 60000);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
      <IconHeart size={56} className="text-heart opacity-40" />
      <h2 className="text-2xl font-bold">You&rsquo;re out of hearts</h2>
      <p className="text-muted">A heart refills every 20 minutes — the next one in about {mins} minute{mins === 1 ? "" : "s"}. Practice sessions don&rsquo;t use hearts, and each one you finish earns a heart back.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/practice" className="rounded-xl bg-ink px-5 py-3 font-semibold text-surface">
          Practise to earn a heart
        </Link>
        <Link href={backHref} className="rounded-xl border-2 border-line px-5 py-3 font-semibold">
          Back to the path
        </Link>
      </div>
      <p className="text-sm text-muted">
        You can turn hearts off in <Link href="/profile" className="underline">Profile</Link>.
      </p>
    </div>
  );
}

function Complete({
  reward,
  lang,
  title,
  mistakes,
  backHref,
  nextHref,
  practice,
  lessonId,
  concepts,
}: {
  reward: Reward;
  lang: Lang;
  title: string;
  mistakes: number;
  backHref: string;
  nextHref?: string;
  practice: boolean;
  lessonId: string;
  concepts: Concept[];
}) {
  const router = useRouter();
  useEffect(() => {
    if (practice) import("@/lib/store").then((s) => s.gainHeart());
  }, [practice]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") router.push(nextHref ?? backHref);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, nextHref, backHref]);
  const achievements = ACHIEVEMENTS.filter((a) => reward.newAchievements.includes(a.id));
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <div className="rise flex flex-col items-center gap-3">
        <div className="grid h-24 w-24 place-items-center rounded-[28px]" style={{ background: LANG_META[lang].soft }}>
          <IconTrophy size={52} style={{ color: LANG_META[lang].color }} />
        </div>
        <h1 className="text-[2.2rem] font-bold">{reward.perfect ? "Perfect lesson" : practice ? "Practice complete" : "Lesson complete"}</h1>
        <p className="text-muted">{title}</p>
      </div>
      <div className="rise grid w-full grid-cols-3 gap-3" style={{ animationDelay: "120ms" }}>
        <Stat icon={<IconBolt size={22} className="text-gold" />} value={`+${reward.xp}`} label="XP earned" />
        <Stat icon={<IconFlame size={22} className="text-[#f08c00]" />} value={String(reward.streak)} label={reward.streakExtended ? "Streak extended" : "Day streak"} />
        <Stat icon={<IconCheck size={22} className="text-good" />} value={mistakes === 0 ? "100%" : String(mistakes)} label={mistakes === 0 ? "Accuracy" : mistakes === 1 ? "Mistake" : "Mistakes"} />
      </div>
      {reward.goalReached && <p className="rise rounded-xl bg-gold-soft px-4 py-2.5 font-semibold text-gold-ink" style={{ animationDelay: "220ms" }}>Daily goal reached.</p>}
      {achievements.length > 0 && (
        <div className="rise w-full rounded-xl border border-line bg-surface p-4 text-left" style={{ animationDelay: "300ms" }}>
          <div className="mb-2 text-sm font-semibold text-muted">New achievement{achievements.length > 1 ? "s" : ""}</div>
          {achievements.map((a) => (
            <div key={a.id} className="flex items-center gap-3 py-1">
              <IconTrophy size={20} className="text-gold-ink" />
              <span className="font-semibold">{a.title}</span>
              <span className="text-sm text-muted">{a.detail}</span>
            </div>
          ))}
        </div>
      )}
      {concepts.length > 0 && (
        <section className="rise w-full rounded-xl border border-line bg-surface p-4 text-left" style={{ animationDelay: "360ms" }} aria-labelledby="learned-h">
          <h2 id="learned-h" className="mb-2 text-sm font-semibold text-muted">
            What you learned
          </h2>
          <ul className="flex flex-col gap-2.5">
            {concepts.map((c) => (
              <li key={c.id} className="text-[14.5px] leading-snug">
                <span className="font-semibold">{c.title}</span>
                {c.analogy && <span className="text-muted"> — {inline(firstSentence(c.analogy))}</span>}
              </li>
            ))}
          </ul>
          <Link href={`/revise?lesson=${lessonId}`} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-2">
            <IconCards size={16} />
            Lock it in: 1-minute flashcard recap
          </Link>
        </section>
      )}
      {practice && <p className="text-sm text-muted">+1 heart for practising.</p>}
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <Link href={backHref} className="flex-1 rounded-xl border-2 border-line bg-surface px-5 py-3 font-semibold">
          Back to the path
        </Link>
        {nextHref && (
          <Link href={nextHref} className="flex-1 rounded-xl px-5 py-3 font-semibold text-on-accent" style={{ background: LANG_META[lang].color }}>
            Next lesson
          </Link>
        )}
      </div>
    </main>
  );
}

function firstSentence(s: string): string {
  const m = s.match(/^.*?[.!?](\s|$)/);
  return (m ? m[0] : s).trim();
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border border-line bg-surface px-2 py-3">
      {icon}
      <div className="font-display text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
