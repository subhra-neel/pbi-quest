"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ExerciseWithId } from "@/content/types";
import type { Lang, RunOutput } from "@/lib/engines/types";
import { gradeCode, isWarm, rPackagesFor, runCode, warmUp } from "@/lib/engines/run";
import { reportGrade } from "@/lib/report";
import { CodeBlock, CodeEditor } from "./code-editor";
import { Markdown, inline } from "./markdown";
import { MatrixTable, RunResult } from "./result-view";
import { DataPreview } from "./data-preview";
import { IconBulb, IconPlay } from "./icons";
import { LANG_META } from "@/lib/langs";
import { TABLES } from "@/lib/data/model";
import { hintLadder, looksLikeCode, splitCodeHint } from "@/lib/hints";

const TABLE_NAMES = TABLES.map((t) => t.name);

export interface CheckOutcome {
  correct: boolean;
  message?: string;
  details?: string[];
  tips?: string[];
  glossaryHref?: string;
  /** Counted as a solved coding challenge. */
  solvedCode?: boolean;
  /** Shown solution: still counts as a mistake. */
  revealed?: boolean;
  /** On a correct hands-on answer written differently from the reference: the model answer to compare with. */
  modelAnswer?: string;
}

export interface ExerciseProps {
  lang: Lang;
  ex: ExerciseWithId;
  locked: boolean; // after checking
  setCheck: (fn: (() => Promise<CheckOutcome> | CheckOutcome) | null) => void;
}

export { seededShuffle } from "@/lib/shuffle";
import { seededShuffle } from "@/lib/shuffle";

/** Code compared without comments, spacing or case, to tell "same answer" from "a different way". */
const squash = (s: string) =>
  s
    .replace(/(--|\/\/|#)[^\n]*/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function Exercise(props: ExerciseProps) {
  switch (props.ex.type) {
    case "concept":
      return <ConceptCard {...props} />;
    case "mcq":
      return <Mcq {...props} />;
    case "fill":
      return <Fill {...props} />;
    case "arrange":
      return <Arrange {...props} />;
    case "match":
      return <Match {...props} />;
    case "code":
      return <CodeChallenge {...props} />;
  }
}

// ---------------------------------------------------------------------------

export function Analogy({ text }: { text: string }) {
  return (
    <aside className="flex gap-3 rounded-xl border border-line bg-gold-soft px-4 py-3.5 text-[15px] leading-relaxed">
      <IconBulb size={22} className="mt-0.5 shrink-0 text-gold-ink" />
      <div>
        <div className="mb-0.5 text-sm font-semibold text-gold-ink">Think of it like this</div>
        <p>{inline(text)}</p>
      </div>
    </aside>
  );
}

function ConceptCard({ ex, lang, setCheck }: ExerciseProps) {
  useEffect(() => {
    setCheck(() => ({ correct: true }));
  }, [setCheck]);
  if (ex.type !== "concept") return null;
  return (
    <div className="flex flex-col gap-5">
      <div className="text-sm font-semibold" style={{ color: LANG_META[lang].ink }}>
        New idea
      </div>
      <h2 className="text-[1.9rem] font-bold">{ex.title}</h2>
      <Markdown text={ex.body} className="max-w-[68ch] text-[16.5px] leading-relaxed" />
      {ex.analogy && <Analogy text={ex.analogy} />}
      {ex.code && <CodeBlock lang={lang} code={ex.code} />}
      {ex.tip && <p className="text-sm text-muted">{ex.tip}</p>}
    </div>
  );
}

function Prompt({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[1.45rem] font-bold leading-snug">{children}</h2>;
}

function Mcq({ ex, lang, locked, setCheck }: ExerciseProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const order = useMemo(() => (ex.type === "mcq" ? seededShuffle(ex.options.map((_, i) => i), ex.id) : []), [ex]);
  useEffect(() => {
    if (ex.type !== "mcq") return;
    setCheck(
      picked === null
        ? null
        : () =>
            picked === ex.answer
              ? { correct: true, message: ex.explain }
              : { correct: false, message: `The answer is **${ex.options[ex.answer]}**. ${ex.explain}`, details: [`You chose: ${ex.options[picked]}`] },
    );
  }, [picked, ex, setCheck]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (locked || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement)?.isContentEditable) return;
      const n = Number(e.key);
      if (n >= 1 && n <= order.length) setPicked(order[n - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, locked]);
  if (ex.type !== "mcq") return null;
  return (
    <div className="flex flex-col gap-5">
      <Prompt>{inline(ex.prompt.split("\n\n")[0])}</Prompt>
      {ex.prompt.includes("\n\n") && <pre className="rounded-lg border border-line bg-surface px-4 py-3 font-mono text-[14px] whitespace-pre-wrap">{ex.prompt.split("\n\n").slice(1).join("\n\n")}</pre>}
      {ex.code && <CodeBlock lang={lang} code={ex.code} />}
      <div className="grid gap-2.5" role="radiogroup" aria-label="Answers">
        {order.map((oi, n) => {
          const sel = picked === oi;
          const showGood = locked && oi === ex.answer;
          const showBad = locked && sel && oi !== ex.answer;
          return (
            <button
              key={oi}
              type="button"
              role="radio"
              aria-checked={sel}
              disabled={locked}
              onClick={() => setPicked(oi)}
              className={`flex items-center gap-3 rounded-xl border-2 bg-surface px-4 py-3 text-left text-[15.5px] transition-colors ${
                showGood ? "border-good bg-good-soft" : showBad ? "border-bad bg-bad-soft" : sel ? "border-ink" : "border-line hover:border-line-strong"
              }`}
            >
              <kbd className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-line text-xs text-muted">{n + 1}</kbd>
              <span>{inline(ex.options[oi])}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Fill({ ex, locked, setCheck }: ExerciseProps) {
  const blanks = ex.type === "fill" ? ex.answers.length : 0;
  const [vals, setVals] = useState<string[]>(() => Array(blanks).fill(""));
  const bank = useMemo(() => (ex.type === "fill" && ex.bank ? seededShuffle(ex.bank, ex.id) : null), [ex]);
  useEffect(() => {
    if (ex.type !== "fill") return;
    const ready = vals.every((v) => v.trim() !== "");
    setCheck(!ready ? null : () => ({ correct: vals.every((v, i) => ex.answers[i].some((a) => norm(a) === norm(v))), message: `Answer: ${ex.answers.map((a) => a[0]).join(" · ")}. ${ex.explain}` }));
  }, [vals, ex, setCheck]);
  if (ex.type !== "fill") return null;
  const parts = ex.template.split("___");
  const put = (word: string) => {
    const i = vals.findIndex((v) => v === "");
    if (i < 0) return;
    const next = [...vals];
    next[i] = word;
    setVals(next);
  };
  return (
    <div className="flex flex-col gap-6">
      <Prompt>{inline(ex.prompt)}</Prompt>
      <pre className="whitespace-pre-wrap rounded-xl border border-line bg-surface px-4 py-4 font-mono text-[15px] leading-[2.4]">
        {parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < blanks &&
              (bank ? (
                <button
                  type="button"
                  disabled={locked || !vals[i]}
                  onClick={() => setVals(vals.map((v, j) => (j === i ? "" : v)))}
                  aria-label={vals[i] ? `Blank ${i + 1}: ${vals[i]}. Click to clear.` : `Blank ${i + 1}, empty`}
                  className={`mx-0.5 inline-block min-w-[4.5rem] rounded-md border-b-2 px-2 align-middle leading-7 ${vals[i] ? "border-ink bg-sunk" : "border-dashed border-line-strong text-transparent"}`}
                >
                  {vals[i] || "____"}
                </button>
              ) : (
                <input
                  value={vals[i]}
                  disabled={locked}
                  onChange={(e) => setVals(vals.map((v, j) => (j === i ? e.target.value : v)))}
                  aria-label={`Blank ${i + 1}`}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="mx-0.5 w-28 rounded-md border-b-2 border-line-strong bg-sunk px-2 font-mono align-middle leading-7 outline-none focus:border-ink"
                />
              ))}
          </span>
        ))}
      </pre>
      {bank && (
        <div className="flex flex-wrap gap-2">
          {bank.map((w, i) => {
            const used = vals.filter((v) => v === w).length >= bank.filter((b) => b === w).length;
            return (
              <button key={i} type="button" disabled={locked || used} onClick={() => put(w)} className={`rounded-lg border-2 border-line bg-surface px-3 py-1.5 font-mono text-[14px] shadow-[0_2px_0_var(--line)] ${used ? "opacity-30" : "hover:border-line-strong"}`}>
                {w}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Arrange({ ex, locked, setCheck }: ExerciseProps) {
  const pool = useMemo(() => (ex.type === "arrange" ? seededShuffle([...ex.tokens, ...ex.distractors].map((t, i) => ({ t, i })), ex.id) : []), [ex]);
  const [chosen, setChosen] = useState<number[]>([]);
  useEffect(() => {
    if (ex.type !== "arrange") return;
    setCheck(chosen.length === 0 ? null : () => ({ correct: chosen.map((i) => pool.find((p) => p.i === i)!.t).join("\u0001") === ex.tokens.join("\u0001"), message: `${ex.tokens.join(" ")} — ${ex.explain}` }));
  }, [chosen, ex, pool, setCheck]);
  if (ex.type !== "arrange") return null;
  return (
    <div className="flex flex-col gap-6">
      <Prompt>{inline(ex.prompt)}</Prompt>
      <div className="flex min-h-[64px] flex-wrap content-start gap-2 border-b-2 border-line pb-3" aria-label="Your answer">
        {chosen.map((i) => (
          <button key={i} type="button" disabled={locked} onClick={() => setChosen(chosen.filter((c) => c !== i))} className="rounded-lg border-2 border-ink bg-surface px-3 py-1.5 font-mono text-[14px]">
            {pool.find((p) => p.i === i)!.t}
          </button>
        ))}
        {chosen.length === 0 && <span className="self-center text-sm text-muted">Tap the pieces below in order.</span>}
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Pieces">
        {pool.map((p) => (
          <button key={p.i} type="button" disabled={locked || chosen.includes(p.i)} onClick={() => setChosen([...chosen, p.i])} className={`rounded-lg border-2 border-line bg-surface px-3 py-1.5 font-mono text-[14px] shadow-[0_2px_0_var(--line)] ${chosen.includes(p.i) ? "opacity-25" : "hover:border-line-strong"}`}>
            {p.t}
          </button>
        ))}
      </div>
    </div>
  );
}

function Match({ ex, locked, setCheck }: ExerciseProps) {
  const pairs = useMemo(() => (ex.type === "match" ? ex.pairs : []), [ex]);
  const left = useMemo(() => seededShuffle(pairs.map((_, i) => i), ex.id + "L"), [pairs, ex.id]);
  const right = useMemo(() => seededShuffle(pairs.map((_, i) => i), ex.id + "R"), [pairs, ex.id]);
  const [sel, setSel] = useState<number | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const misses = useRef(0);
  useEffect(() => {
    setCheck(done.length === pairs.length ? () => ({ correct: misses.current === 0, message: misses.current ? `Matched with ${misses.current} wrong pairing${misses.current > 1 ? "s" : ""}. The pairs are:` : "All pairs matched.", details: misses.current ? pairs.map(([a, b]) => `\`${a}\` → ${b}`) : undefined }) : null);
  }, [done, pairs.length, setCheck]);
  const pickRight = (ri: number) => {
    if (sel === null) return;
    if (ri === sel) {
      setDone([...done, sel]);
      setSel(null);
    } else {
      misses.current++;
      setWrong(ri);
      setTimeout(() => setWrong(null), 450);
    }
  };
  const btn = "rounded-xl border-2 bg-surface px-3 py-3 text-left text-[14.5px] transition-colors min-h-[56px]";
  return (
    <div className="flex flex-col gap-5">
      <Prompt>{ex.type === "match" ? ex.prompt : ""}</Prompt>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2.5">
          {left.map((i) => (
            <button key={i} type="button" disabled={locked || done.includes(i)} aria-pressed={sel === i} onClick={() => setSel(i)} className={`${btn} font-mono ${done.includes(i) ? "border-good/50 bg-good-soft opacity-60" : sel === i ? "border-ink" : "border-line hover:border-line-strong"}`}>
              {pairs[i][0]}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2.5">
          {right.map((i) => (
            <button key={i} type="button" disabled={locked || done.includes(i)} onClick={() => pickRight(i)} className={`${btn} ${done.includes(i) ? "border-good/50 bg-good-soft opacity-60" : wrong === i ? "shake border-bad bg-bad-soft" : "border-line hover:border-line-strong"}`}>
              {pairs[i][1]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Coding challenges
// ---------------------------------------------------------------------------

function engineName(lang: Lang) {
  return lang === "python" ? "Python" : lang === "r" ? "R" : lang === "sql" ? "SQL" : "";
}

export function CodeChallenge({ ex, lang, locked, setCheck }: ExerciseProps) {
  const c = ex.type === "code" ? ex : null;
  const [src, setSrc] = useState(c?.starter ?? "");
  const [out, setOut] = useState<RunOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [fails, setFails] = useState(0);
  const [target, setTarget] = useState<RunOutput | null>(null);
  const [showTarget, setShowTarget] = useState(false);
  const [warming, setWarming] = useState(() => !isWarm(lang, c?.solution));
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!isWarm(lang, c?.solution)) {
      warmUp(lang, c?.solution)
        .catch(() => {})
        .finally(() => setWarming(false));
    }
  }, [lang, c?.solution]);

  const run = async () => {
    if (!c || busy) return;
    setBusy(true);
    setOut(await runCode(lang, src, c.check));
    setBusy(false);
  };

  const loadTarget = async () => {
    if (!c) return;
    setShowTarget((s) => !s);
    if (!target) setTarget(await runCode(lang, c.solution, c.check));
  };

  useEffect(() => {
    if (!c) return;
    setCheck(
      src.trim() === "" || src.trim() === c.starter.trim()
        ? null
        : async () => {
            setBusy(true);
            const g = await gradeCode(lang, src, c.solution, c.check);
            setBusy(false);
            reportGrade(c.id, g, c.check);
            if (g.user) setOut(g.user);
            if (!g.pass) setFails((f) => f + 1);
            return {
              // A pass is a pass: after the solution was shown it earns no credit
              // (solvedCode) and is recorded as a mistake, but it must not keep
              // failing, or there is no way to move on.
              correct: g.pass,
              solvedCode: g.pass && !revealed,
              revealed: revealed && g.pass,
              message: g.pass ? (revealed ? "That's the solution. It's saved to Fix mistakes, so you can write it yourself later." : c.explain ?? g.message) : g.message,
              modelAnswer: g.pass && !revealed && squash(src) !== squash(c.solution) ? c.solution : undefined,
              details: g.details,
              tips: g.pass ? undefined : g.tips,
              glossaryHref: g.pass ? undefined : g.user?.glossaryHref,
            };
          },
    );
  }, [src, c, lang, setCheck, revealed]);

  if (!c) return null;
  const hints = hintLadder(lang, c);
  const tablesMentioned = TABLE_NAMES.filter((t) => new RegExp(`\\b${t}\\b`).test(c.solution + c.prompt));
  const isDaxMeasure = lang === "dax" && c.check.dax?.mode === "measure";
  const isVisualCalc = lang === "dax" && c.check.dax?.mode === "visual";

  return (
    <div className="flex flex-col gap-4">
      <div className="text-sm font-semibold" style={{ color: LANG_META[lang].ink }}>
        Hands-on {isDaxMeasure ? "· your measure is shown in a matrix visual" : isVisualCalc ? "· visual calculations on a matrix visual" : ""}
      </div>
      <h2 className="text-[1.35rem] font-bold leading-snug">{inline(c.prompt)}</h2>
      {(c.check.dax?.mode === "measure" || c.check.dax?.mode === "visual") && lang === "dax" && (
        <p className="text-sm text-muted">
          Visual: rows = {c.check.dax.rows.join(", ")}
          {c.check.dax.slicers?.length ? ` · slicer: ${c.check.dax.slicers.map((s) => `${s.column} = ${s.values.join(", ")}`).join("; ")}` : ""}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <CodeEditor lang={lang} value={src} onChange={setSrc} onRun={run} minHeight={170} ariaLabel={`${LANG_META[lang].label} code`} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={run} disabled={busy || locked} className="inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-surface px-3.5 py-1.5 text-sm font-semibold disabled:opacity-50">
              <IconPlay size={14} />
              {busy ? "Running…" : "Run"}
            </button>
            <span className="text-xs text-muted">Ctrl/⌘ + Enter</span>
            <div className="ml-auto flex gap-2">
              {hintsShown < hints.length && (
                <button type="button" onClick={() => setHintsShown(hintsShown + 1)} className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted hover:bg-sunk hover:text-ink">
                  {hintsShown === 0 ? "Hint" : "Next hint"} ({hintsShown + 1}/{hints.length})
                </button>
              )}
              {(fails >= 2 || hintsShown >= hints.length) && !revealed && !locked && (
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(true);
                    setSrc(c.solution);
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted hover:bg-sunk hover:text-ink"
                >
                  Show solution
                </button>
              )}
              <button type="button" onClick={() => setSrc(c.starter)} disabled={locked} className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted hover:bg-sunk hover:text-ink">
                Reset
              </button>
            </div>
          </div>
          {warming && (
            <p className="text-xs text-muted">
              {lang === "r" && rPackagesFor(c.solution).length
                ? `Installing ${rPackagesFor(c.solution).join(", ")} into R in your browser. The first time takes up to a minute; after that it's instant.`
                : `Starting the ${engineName(lang)} engine in your browser — the first run takes a little longer.`}
            </p>
          )}
          {hintsShown > 0 && (
            <ol className="flex flex-col gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-[14px]" aria-label="Hints">
              {hints.slice(0, hintsShown).map((h, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 font-semibold text-muted tabular-nums">{i + 1}.</span>
                  <div className="min-w-0 prose-lite">{h.includes("\n") ? <Markdown text={h} /> : inline(looksLikeCode(h) ? ((c, rest) => `\`${c}\`${rest ? " " + rest : ""}`)(...splitCodeHint(h)) : h)}</div>
                </li>
              ))}
              {hintsShown < hints.length && <li className="text-[13px] text-muted">{hints.length - hintsShown} more hint{hints.length - hintsShown === 1 ? "" : "s"} available.</li>}
            </ol>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          {out ? <RunResult out={out} label="Your result" /> : <div className="grid min-h-[120px] place-items-center rounded-lg border border-dashed border-line-strong px-4 text-center text-sm text-muted">Run your code to see the result here.</div>}
          {!c.check.runOnly && (
            <div>
              <button type="button" onClick={loadTarget} className="text-sm font-medium text-muted underline underline-offset-2 hover:text-ink" aria-expanded={showTarget}>
                {showTarget ? "Hide target result" : "Show target result"}
              </button>
              {showTarget && target?.table && (
                <div className="mt-2">
                  <MatrixTable table={target.table} caption="Target result" />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {tablesMentioned.length > 0 && <DataPreview tables={tablesMentioned} />}
    </div>
  );
}
