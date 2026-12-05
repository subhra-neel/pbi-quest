"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { COURSES, PROJECTS } from "@/content";
import type { ExerciseWithId } from "@/content/types";
import type { Lang } from "@/lib/engines/types";
import { gradeCode } from "@/lib/engines/run";
import { reportIssue } from "@/lib/report";
import { LangMark } from "@/components/lang-mark";
import { LANG_META } from "@/lib/langs";

type CodeEx = Extract<ExerciseWithId, { type: "code" }>;
type Row = { id: string; where: string; status: "waiting" | "running" | "ok" | "fail"; note?: string; ms?: number };

function exercisesFor(lang: Lang, unitId: string): { ex: CodeEx; where: string }[] {
  const course = COURSES.find((c) => c.lang === lang)!;
  const lessons = course.units
    .filter((u) => unitId === "all" || u.id === unitId)
    .flatMap((u) => u.lessons.flatMap((l) => l.exercises.filter((e): e is CodeEx => e.type === "code").map((ex) => ({ ex, where: `${u.title} · ${l.title}` }))));
  const projects =
    unitId === "all" || unitId === "projects"
      ? PROJECTS.flatMap((p) => p.steps.filter((e): e is CodeEx => e.type === "code" && e.id.startsWith(lang + "-")).map((ex) => ({ ex, where: `Project · ${p.title}` })))
      : [];
  return [...lessons, ...projects];
}

/** Runs every lesson's reference solution (must pass) and starter (must fail) through the real in-browser engines. */
export default function SelfTest() {
  const [lang, setLang] = useState<Lang>("r");
  const [unitId, setUnitId] = useState("all");
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);
  const course = COURSES.find((c) => c.lang === lang)!;

  const run = async () => {
    const list = exercisesFor(lang, unitId);
    setRows(list.map(({ ex, where }) => ({ id: ex.id, where, status: "waiting" })));
    setRunning(true);
    stop.current = false;
    for (let i = 0; i < list.length && !stop.current; i++) {
      const { ex } = list[i];
      setRows((rs) => rs.map((r, j) => (j === i ? { ...r, status: "running" } : r)));
      const t0 = performance.now();
      let note: string | undefined;
      try {
        const ref = await gradeCode(lang, ex.solution, ex.solution, ex.check);
        if (!ref.pass) note = `Reference answer didn't pass: ${ref.message}`;
        else {
          const st = await gradeCode(lang, ex.starter, ex.solution, ex.check);
          if (st.pass) note = "The starter code already passes, so the exercise teaches nothing.";
        }
      } catch (e) {
        note = `Crashed: ${(e as Error).message}`;
      }
      if (note) reportIssue(ex.id, "selftest-failed", note);
      const ms = Math.round(performance.now() - t0);
      setRows((rs) => rs.map((r, j) => (j === i ? { ...r, status: note ? "fail" : "ok", note, ms } : r)));
    }
    setRunning(false);
  };

  const done = rows.filter((r) => r.status === "ok" || r.status === "fail").length;
  const failed = rows.filter((r) => r.status === "fail");
  const summary = rows.length ? `${done} of ${rows.length} checked · ${failed.length} problem${failed.length === 1 ? "" : "s"}` : "";
  const report = [`PBI Quest self-test, ${course.name}, ${new Date().toISOString()}`, summary, ...failed.map((r) => `${r.id}: ${r.note}`)].join("\n");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[2rem] font-bold">Lesson self-test</h1>
        <p className="max-w-[66ch] text-muted">
          Runs every hands-on exercise in this browser, using the same engines as the lessons: the reference answer must pass and the starter code must not. Problems are reported to the app automatically, so you don&apos;t need to copy them anywhere.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Course">
          {COURSES.map((c) => (
            <button
              key={c.lang}
              type="button"
              role="tab"
              aria-selected={lang === c.lang}
              disabled={running}
              onClick={() => (setLang(c.lang), setUnitId("all"), setRows([]))}
              className={`flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${lang === c.lang ? "border-ink bg-surface" : "border-transparent text-muted hover:text-ink"}`}
            >
              <LangMark lang={c.lang} size={22} />
              {LANG_META[c.lang].label}
            </button>
          ))}
        </div>
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <span className="text-muted">Unit</span>
          <select value={unitId} disabled={running} onChange={(e) => (setUnitId(e.target.value), setRows([]))} className="min-w-0 max-w-[16rem] rounded-md border border-line bg-surface px-2 py-1">
            <option value="all">All units</option>
            {course.units.map((u, i) => (
              <option key={u.id} value={u.id}>
                {i + 1}. {u.title}
              </option>
            ))}
            <option value="projects">Project steps</option>
          </select>
        </label>
        {running ? (
          <button type="button" onClick={() => (stop.current = true)} className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold">
            Stop
          </button>
        ) : (
          <button type="button" onClick={run} className="rounded-lg px-4 py-2 text-sm font-semibold text-on-accent" style={{ background: LANG_META[lang].color }}>
            Run self-test
          </button>
        )}
      </div>

      {(lang === "python" || lang === "r") && !rows.length && (
        <p className="max-w-[66ch] text-sm text-muted">
          The first run downloads the {lang === "python" ? "Python" : "R"} engine{lang === "r" ? " and, for the ggplot2 unit, the ggplot2 package" : ""}, which can take a minute or two.
        </p>
      )}

      {rows.length > 0 && (
        <section className="flex flex-col gap-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`font-semibold ${failed.length ? "text-bad" : done === rows.length ? "text-good" : ""}`}>
              {summary}
              {!running && done === rows.length && !failed.length ? ". Every exercise works in this browser." : ""}
            </p>
            {!running && failed.length > 0 && (
              <button type="button" onClick={() => navigator.clipboard?.writeText(report).catch(() => {})} className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold hover:border-line-strong">
                Copy problem list
              </button>
            )}
          </div>
          <ol className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-0.5 px-4 py-2.5 text-sm sm:flex-row sm:items-baseline sm:gap-4">
                <span className={`w-20 shrink-0 font-semibold ${r.status === "ok" ? "text-good" : r.status === "fail" ? "text-bad" : "text-muted"}`}>
                  {r.status === "ok" ? "Works" : r.status === "fail" ? "Problem" : r.status === "running" ? "Running…" : "Waiting"}
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={/-s\d+$/.test(r.id) ? `/project/${r.id.split("-")[1]}` : `/lesson/${r.id.replace(/-e\d+$/, "")}`} className="font-mono text-[12.5px] underline-offset-2 hover:underline">
                    {r.id}
                  </Link>
                  <span className="text-muted"> · {r.where}</span>
                  {r.note && <span className="mt-1 block break-words text-bad">{r.note}</span>}
                </span>
                {r.ms !== undefined && <span className="shrink-0 tabular-nums text-xs text-muted">{(r.ms / 1000).toFixed(1)} s</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
