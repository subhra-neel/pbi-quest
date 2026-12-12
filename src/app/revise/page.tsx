"use client";
/**
 * Flashcards: revise concepts from finished lessons in a few minutes.
 * Front: the idea's name. Back: the explanation, its everyday analogy and an
 * example. "Knew it" / "Shaky" schedules the card (src/lib/flashcards.ts).
 *
 *   /revise              due + new cards from every finished lesson
 *   /revise?lang=dax     one course
 *   /revise?lesson=<id>  every concept in one lesson (a quick recap)
 */
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { buildRound, deckStats, eligibleCards, DAY_MS, type Card, type Rating } from "@/lib/flashcards";
import { completeLesson, rateConcept, useHydrated, useProgress, type Reward } from "@/lib/store";
import { requeueMissed } from "@/lib/session-queue";
import { ALL_CARDS } from "@/components/flashcards-card";
import { Analogy } from "@/components/exercises";
import { Markdown } from "@/components/markdown";
import { CodeBlock } from "@/components/code-editor";
import { LangMark } from "@/components/lang-mark";
import { IconBolt, IconCards, IconCheck, IconX } from "@/components/icons";
import { LANGS, LANG_META, isLang } from "@/lib/langs";
import { findLesson } from "@/content";

function ReviseInner() {
  const params = useSearchParams();
  const langParam = params.get("lang");
  const lang = langParam && isLang(langParam) ? langParam : null;
  const lessonParam = params.get("lesson");
  const lessonHit = lessonParam ? findLesson(lessonParam) : undefined;
  const p = useProgress();
  const hydrated = useHydrated();
  const [anyway, setAnyway] = useState(false);
  const [now] = useState(() => Date.now());
  const [roundNo, setRoundNo] = useState(0);

  const deck = useMemo(() => eligibleCards(ALL_CARDS, p.lessons, { lang, lesson: lessonHit?.lesson.id }), [p.lessons, lang, lessonHit]);

  // Build the round once (per "another round"), so rating cards doesn't reshuffle it.
  const [round, setRound] = useState<Card[] | null>(null);
  const built = useRef(-1);
  useEffect(() => {
    if (!hydrated || built.current === roundNo) return;
    built.current = roundNo;
    const now = Date.now();
    setRound(lessonHit ? buildRound(deck, p.cards ?? {}, now, { size: deck.length, fill: true }) : buildRound(deck, p.cards ?? {}, now, { fill: anyway }));
  }, [hydrated, roundNo, deck, p.cards, anyway, lessonHit]);

  const backHref = lessonHit ? `/learn/${lessonHit.course.lang}` : "/practice";

  if (!hydrated || !round) return null;

  if (round.length === 0) {
    const stats = deckStats(deck, p.cards ?? {}, now);
    const nextDue = Math.min(...deck.map((c) => p.cards?.[c.id]?.due ?? Infinity));
    const days = Number.isFinite(nextDue) ? Math.max(1, Math.ceil((nextDue - now) / DAY_MS)) : null;
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
        <IconCards size={52} className="text-muted" />
        {deck.length === 0 ? (
          <>
            <h1 className="text-2xl font-bold">No flashcards yet</h1>
            <p className="text-muted">Every idea you meet in a lesson becomes a flashcard once you finish that lesson{lang ? ` in ${LANG_META[lang].label}` : ""}.</p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">All caught up</h1>
            <p className="text-muted">
              {stats.total} card{stats.total === 1 ? "" : "s"} scheduled{days ? `; the next one is due in ${days} day${days === 1 ? "" : "s"}` : ""}. Coming back when they&rsquo;re due is what makes them stick.
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => {
                setAnyway(true);
                setRound(null);
                setRoundNo((n) => n + 1);
              }}
              className="rounded-xl bg-ink px-5 py-3 font-semibold text-surface"
            >
              Revise anyway
            </button>
          </>
        )}
        <LangFilter current={lang} />
        <Link href={backHref} className="text-sm font-semibold text-muted underline underline-offset-2 hover:text-ink">
          Back
        </Link>
      </main>
    );
  }

  return (
    <Session
      key={roundNo}
      cards={round}
      title={lessonHit ? `Recap · ${lessonHit.lesson.title}` : lang ? `${LANG_META[lang].label} flashcards` : "Flashcards"}
      backHref={backHref}
      onAgain={() => {
        setAnyway(true);
        setRound(null);
        setRoundNo((n) => n + 1);
      }}
    />
  );
}

function LangFilter({ current }: { current: string | null }) {
  return (
    <nav className="flex flex-wrap justify-center gap-2 text-sm" aria-label="Flashcards by course">
      <Link href="/revise" aria-current={!current ? "page" : undefined} className={`rounded-lg border-2 px-3 py-1.5 font-medium ${!current ? "border-ink" : "border-line text-muted hover:text-ink"}`}>
        All courses
      </Link>
      {LANGS.map((l) => (
        <Link key={l} href={`/revise?lang=${l}`} aria-current={current === l ? "page" : undefined} className={`flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 font-medium ${current === l ? "border-ink" : "border-line text-muted hover:text-ink"}`}>
          <LangMark lang={l} size={18} />
          {LANG_META[l].label}
        </Link>
      ))}
    </nav>
  );
}

function Session({ cards, title, backHref, onAgain }: { cards: Card[]; title: string; backHref: string; onAgain: () => void }) {
  const [queue, setQueue] = useState(() => cards.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [knew, setKnew] = useState(0);
  const [shakyCount, setShakyCount] = useState(0);
  const shaky = useRef(new Set<string>());
  const requeued = useRef(new Set<string>());
  const [reward, setReward] = useState<Reward | null>(null);
  const card = cards[queue[pos]];

  const rate = useCallback(
    (r: Rating) => {
      if (!flipped || reward || !card) return;
      // A card's first answer in the round is the one that schedules it; a shaky
      // card comes back once at the end of the round for another go.
      if (!shaky.current.has(card.id)) {
        rateConcept(card.id, r);
        if (r === "knew") setKnew((k) => k + 1);
      }
      if (r === "shaky") {
        if (!shaky.current.has(card.id)) setShakyCount((n) => n + 1);
        shaky.current.add(card.id);
        setQueue((q) => requeueMissed(q, pos, card.id, requeued.current));
      }
      setFlipped(false);
      setPos((x) => x + 1);
      window.scrollTo({ top: 0 });
    },
    [flipped, reward, card, pos],
  );

  // Finished once we step past the end of the (possibly extended) queue.
  useEffect(() => {
    if (pos >= queue.length && !reward) setReward(completeLesson({ lessonId: "flashcards", mistakes: shaky.current.size, codeSolved: 0, practice: true }));
  }, [pos, queue.length, reward]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.key === " " || e.key === "Enter") && !flipped && !reward) {
        if ((e.target as HTMLElement)?.tagName === "A") return;
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && (e.key === "1" || e.key.toLowerCase() === "s")) rate("shaky");
      else if (flipped && (e.key === "2" || e.key.toLowerCase() === "k" || e.key === "Enter")) {
        e.preventDefault();
        rate("knew");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, rate, reward]);

  if (reward || !card) {
    return <Done reward={reward} total={cards.length} shaky={shakyCount} knew={knew} backHref={backHref} onAgain={onAgain} />;
  }

  const meta = LANG_META[card.lang];
  const pct = Math.min(100, (pos / queue.length) * 100);
  const c = card.concept;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-[820px] items-center gap-4 px-4 py-3">
          <Link href={backHref} aria-label="Leave flashcards" className="rounded-lg p-1.5 text-muted hover:bg-sunk hover:text-ink">
            <IconX size={22} />
          </Link>
          <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Round progress">
            <div className="h-full rounded-full bg-[#0c8599] transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-sm font-semibold tabular-nums text-muted">
            {Math.min(pos + 1, queue.length)}/{queue.length}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-44 pt-6">
        <div className="mb-3 text-sm text-muted">{title}</div>
        <article
          key={`${card.id}-${pos}`}
          className="rise flex flex-col gap-5 rounded-2xl border-2 bg-surface p-6"
          style={{ borderColor: flipped ? meta.color : "var(--line)", boxShadow: "var(--shadow)" }}
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5 text-[13px] font-medium" style={{ color: meta.ink }}>
            <LangMark lang={card.lang} size={22} />
            <span className="min-w-0 truncate">
              {card.courseName} · Unit {card.unitIndex + 1} · {card.lesson.title}
            </span>
          </div>
          <h1 className="text-[2rem] font-bold leading-tight">{c.title}</h1>
          {!flipped ? (
            <div className="flex flex-col gap-4">
              <p className="text-muted">Before you flip, say it out loud or in your head:</p>
              <ul className="flex flex-col gap-2 text-[15.5px]">
                <li className="flex gap-2">
                  <span className="font-semibold text-muted">1.</span> What does it do, and when would you reach for it?
                </li>
                <li className="flex gap-2">
                  <span className="font-semibold text-muted">2.</span> {c.analogy ? "What everyday thing is it like?" : "How would you write it?"}
                </li>
              </ul>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <Markdown text={c.body} className="max-w-[68ch] text-[16px] leading-relaxed" />
              {c.analogy && <Analogy text={c.analogy} />}
              {c.code && <CodeBlock lang={card.lang} code={c.code} />}
              {c.tip && <p className="text-sm text-muted">{c.tip}</p>}
              <Link href={`/lesson/${card.lesson.id}`} className="self-start text-sm font-medium text-muted underline underline-offset-2 hover:text-ink">
                Practise it hands-on in “{card.lesson.title}”
              </Link>
            </div>
          )}
        </article>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-surface">
        <div className="mx-auto flex max-w-[820px] flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-muted">{flipped ? "How well did you recall it?" : "Recall first, then flip."}</p>
          {!flipped ? (
            <button type="button" autoFocus onClick={() => setFlipped(true)} className="min-w-[180px] rounded-xl bg-ink px-6 py-3 font-semibold text-surface shadow-[0_3px_0_rgba(0,0,0,.25)]">
              Show answer <Kbd>Space</Kbd>
            </button>
          ) : (
            <div className="flex gap-2">
              <button type="button" onClick={() => rate("shaky")} className="flex-1 rounded-xl border-2 border-bad bg-surface px-5 py-3 font-semibold text-bad sm:min-w-[150px]">
                Shaky <Kbd>1</Kbd>
              </button>
              <button type="button" autoFocus onClick={() => rate("knew")} className="flex-1 rounded-xl bg-good px-5 py-3 font-semibold text-on-accent shadow-[0_3px_0_rgba(0,0,0,.25)] sm:min-w-[150px]">
                Knew it <Kbd>2</Kbd>
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="ml-1.5 hidden rounded border border-current/40 px-1.5 py-px text-[11px] font-medium opacity-70 sm:inline">{children}</kbd>;
}

function Done({ reward, total, shaky, knew, backHref, onAgain }: { reward: Reward | null; total: number; shaky: number; knew: number; backHref: string; onAgain: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <div className="rise flex flex-col items-center gap-3">
        <div className="grid h-24 w-24 place-items-center rounded-[28px] bg-[#e3f4f7] dark:bg-[#0d2e33]">
          <IconCards size={50} className="text-[#0c8599]" />
        </div>
        <h1 className="text-[2.1rem] font-bold">{shaky === 0 ? "Every card recalled" : "Round complete"}</h1>
        <p className="text-muted">
          {total} card{total === 1 ? "" : "s"} revised.{" "}
          {shaky > 0 ? `The ${shaky} shaky one${shaky === 1 ? " comes" : "s come"} back tomorrow; the rest later, each time a little further apart.` : "They come back later, each time a little further apart."}
        </p>
      </div>
      <div className="rise grid w-full grid-cols-3 gap-3" style={{ animationDelay: "120ms" }}>
        <Stat icon={<IconBolt size={22} className="text-gold" />} value={reward ? `+${reward.xp}` : "–"} label="XP earned" />
        <Stat icon={<IconCheck size={22} className="text-good" />} value={String(knew)} label="Knew it" />
        <Stat icon={<IconX size={22} className="text-bad" />} value={String(shaky)} label="Shaky" />
      </div>
      {reward?.goalReached && <p className="rounded-xl bg-gold-soft px-4 py-2.5 font-semibold text-gold-ink">Daily goal reached.</p>}
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <Link href={backHref} className="flex-1 rounded-xl border-2 border-line bg-surface px-5 py-3 font-semibold">
          Done
        </Link>
        <button type="button" autoFocus onClick={onAgain} className="flex-1 rounded-xl bg-ink px-5 py-3 font-semibold text-surface">
          Another round
        </button>
      </div>
    </main>
  );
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

export default function RevisePage() {
  return (
    <Suspense>
      <ReviseInner />
    </Suspense>
  );
}
