"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { COURSES } from "@/content";
import { allCards, deckStats, eligibleCards } from "@/lib/flashcards";
import { useHydrated, useProgress } from "@/lib/store";
import { IconCards } from "./icons";

export const ALL_CARDS = allCards(COURSES);

/** "N cards due": the quick way into a flashcard round, from Home and Practice. */
export function FlashcardsCard({ className = "", always = false }: { className?: string; always?: boolean }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const [now] = useState(() => Date.now());
  const stats = useMemo(() => deckStats(eligibleCards(ALL_CARDS, p.lessons), p.cards ?? {}, now), [p.lessons, p.cards, now]);
  if (!hydrated || stats.total === 0) return null;
  const ready = stats.due + stats.fresh;
  if (!ready && !always) return null;
  return (
    <Link href="/revise" className={`flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 hover:border-line-strong ${className}`}>
      <IconCards size={26} className={ready ? "text-[#0c8599]" : "text-muted"} />
      <div className="flex-1">
        <div className="font-semibold">
          {ready ? `Flashcards: ${[stats.due && `${stats.due} due`, stats.fresh && `${stats.fresh} new`].filter(Boolean).join(" · ")}` : "Flashcards: all caught up"}
        </div>
        <div className="text-sm text-muted">Flip a concept, recall it with its analogy, rate yourself. 10 cards take about 3 minutes.</div>
      </div>
      <span className="text-sm font-semibold">{ready ? "Revise" : "Open"}</span>
    </Link>
  );
}
