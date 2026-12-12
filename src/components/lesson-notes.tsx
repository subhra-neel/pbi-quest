"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { ExerciseWithId } from "@/content/types";
import type { Lang } from "@/lib/engines/types";
import { Analogy } from "./exercises";
import { Markdown } from "./markdown";
import { CodeBlock } from "./code-editor";
import { IconNotes, IconX } from "./icons";
import { LANG_META } from "@/lib/langs";

type Concept = Extract<ExerciseWithId, { type: "concept" }>;

/**
 * The lesson's concept cards in a side drawer, so you can re-read an idea (and
 * its analogy) while you're on the exercise that uses it.
 */
export function LessonNotes({ open, onClose, concepts, lang, lessonTitle }: { open: boolean; onClose: () => void; concepts: Concept[]; lang: Lang; lessonTitle: string }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<Element | null>(null);
  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      (returnTo.current as HTMLElement | null)?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="notes-title">
      <button type="button" aria-label="Close notes" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-ink/30" />
      <aside className="relative flex h-full w-full max-w-[480px] flex-col border-l border-line bg-canvas shadow-2xl">
        <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
          <IconNotes size={20} style={{ color: LANG_META[lang].ink }} />
          <div className="min-w-0 flex-1">
            <h2 id="notes-title" className="text-lg font-bold">
              Notes
            </h2>
            <p className="truncate text-xs text-muted">{lessonTitle}</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-sunk hover:text-ink" aria-label="Close notes (Esc)">
            <IconX size={20} />
          </button>
        </header>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5">
          {concepts.length === 0 ? (
            <p className="text-muted">This lesson has no concept cards yet.</p>
          ) : (
            concepts.map((c) => (
              <section key={c.id} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
                <h3 className="text-[1.1rem] font-bold">{c.title}</h3>
                <Markdown text={c.body} className="text-[14.5px] leading-relaxed" />
                {c.analogy && <Analogy text={c.analogy} />}
                {c.code && <CodeBlock lang={lang} code={c.code} />}
              </section>
            ))
          )}
          <p className="text-sm text-muted">
            Stuck on an error message?{" "}
            <Link href={`/errors/${lang}`} target="_blank" className="underline underline-offset-2 hover:text-ink">
              {LANG_META[lang].label} errors and fixes
            </Link>{" "}
            opens in a new tab, so you keep your place.
          </p>
        </div>
      </aside>
    </div>
  );
}

/** Confirm before leaving a lesson part-way, so one stray click doesn't lose it. */
export function LeaveDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    stayRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onStay();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onStay]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center px-4" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-text">
      <div className="absolute inset-0 bg-ink/30" onClick={onStay} />
      <div className="rise relative flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-line bg-surface p-6 text-center" style={{ boxShadow: "var(--shadow)" }}>
        <h2 id="leave-title" className="text-xl font-bold">
          Leave this lesson?
        </h2>
        <p id="leave-text" className="text-muted">
          You&rsquo;re part-way through. If you leave now, this lesson starts again from the beginning next time.
        </p>
        <div className="flex flex-col gap-2">
          <button ref={stayRef} type="button" onClick={onStay} className="rounded-xl bg-ink px-5 py-3 font-semibold text-surface">
            Keep learning
          </button>
          <button type="button" onClick={onLeave} className="rounded-xl px-5 py-2.5 font-semibold text-bad hover:bg-bad-soft">
            Leave lesson
          </button>
        </div>
      </div>
    </div>
  );
}
