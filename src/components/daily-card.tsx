"use client";
import Link from "next/link";
import { IconCalendar } from "./icons";
import { today, useHydrated, useProgress } from "@/lib/store";

/** Today's test: built from finished lessons only; shows the score once taken. */
export function DailyCard({ className = "" }: { className?: string }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const finished = Object.keys(p.lessons).filter((id) => /^(dax|m|sql|python|r)-u\d+-l\d+$/.test(id)).length;
  const taken = hydrated && p.daily?.date === today() ? p.daily : undefined;
  if (!hydrated || finished === 0) return null;
  return (
    <Link href="/review?mode=daily" className={`flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 hover:border-line-strong ${className}`}>
      <IconCalendar size={26} className={taken ? "text-good" : "text-[#1c7ed6]"} />
      <div className="flex-1">
        <div className="font-semibold">{taken ? `Daily test done: ${taken.correct} of ${taken.total} right first time` : "Today's daily test"}</div>
        <div className="text-sm text-muted">
          {taken
            ? "A new one is ready tomorrow. You can take today's again for practice."
            : `6 questions with a hands-on challenge, only from the ${finished} lesson${finished === 1 ? "" : "s"} you've finished.`}
        </div>
      </div>
      <span className="text-sm font-semibold">{taken ? "Retake" : "Start"}</span>
    </Link>
  );
}
