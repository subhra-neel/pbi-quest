"use client";
import { useMemo, useState } from "react";
import type { ErrorEntry } from "@/content/errors";
import type { Lang } from "@/lib/engines/types";
import { CodeBlock } from "./code-editor";
import { Analogy } from "./exercises";

/** Searchable list of glossary entries; each has an anchor (#id) the app links to from an error. */
export function ErrorList({ lang, entries }: { lang: Lang; entries: ErrorEntry[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return entries;
    return entries.filter((e) => {
      const text = `${e.message} ${e.where} ${e.why} ${e.fix.join(" ")}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [q, entries]);
  return (
    <div className="flex flex-col gap-5">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Search by message or keyword
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. paste part of the error you got"
          className="w-full max-w-[520px] rounded-lg border border-line-strong bg-surface px-3 py-2 text-[15px] font-normal"
        />
      </label>
      <details className="rounded-xl border border-line bg-surface px-5 py-3 text-[15px]">
        <summary className="cursor-pointer font-semibold">All {entries.length} errors</summary>
        <ul className="mt-2 flex flex-col gap-1">
          {entries.map((e) => (
            <li key={e.id}>
              <a href={`#${e.id}`} className="underline-offset-2 hover:underline">
                {e.message}
              </a>
            </li>
          ))}
        </ul>
      </details>
      {shown.length === 0 && <p className="text-muted">Nothing matches &ldquo;{q}&rdquo;. Try one distinctive word from the message, such as a function or column name.</p>}
      {shown.map((e) => (
        <section key={e.id} id={e.id} className="flex scroll-mt-24 flex-col gap-3 rounded-xl border border-line bg-surface p-5 target:border-ink">
          <h2 className="font-mono text-[15px] font-semibold leading-snug text-bad">{e.message}</h2>
          <p className="text-sm text-muted">{e.where}</p>
          <div className="max-w-[72ch] text-[15.5px] leading-relaxed">
            <h3 className="text-sm font-semibold">Why it happens</h3>
            <p>{e.why}</p>
          </div>
          {e.analogy && <Analogy text={e.analogy} />}
          <div className="max-w-[72ch] text-[15.5px] leading-relaxed">
            <h3 className="text-sm font-semibold">How to fix it</h3>
            <ul className="list-disc pl-5">
              {e.fix.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
          {(e.bad || e.good) && (
            <div className="grid gap-3 md:grid-cols-2">
              {e.bad && (
                <div className="min-w-0">
                  <div className="mb-1 text-sm font-semibold text-bad">Causes it</div>
                  <CodeBlock lang={lang} code={e.bad} />
                </div>
              )}
              {e.good && (
                <div className="min-w-0">
                  <div className="mb-1 text-sm font-semibold text-good">Works</div>
                  <CodeBlock lang={lang} code={e.good} />
                </div>
              )}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
