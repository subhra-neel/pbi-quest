"use client";
import Link from "next/link";
import { useState } from "react";
import type { Project } from "@/content/project-types";
import { formatTarget } from "@/content/project-types";
import type { Lang } from "@/lib/engines/types";
import { LANG_META } from "@/lib/langs";
import { toggleLabItem, useHydrated, useProgress } from "@/lib/store";
import { LessonPlayer } from "./lesson-player";
import { LangMark } from "./lang-mark";
import { IconCheck } from "./icons";
import { inline } from "./markdown";

const langOf = (id: string) => id.split("-")[0] as Lang;

/** The graded steps, played like a lesson. Each step picks its engine from its id. */
export function ProjectSteps({ project }: { project: Project }) {
  return (
    <LessonPlayer
      lang={langOf(project.steps.find((s) => s.type === "code")?.id ?? project.steps[0].id)}
      lessonId={`project-${project.id}`}
      title={project.title}
      label="Project"
      exercises={project.steps}
      backHref={`/projects/${project.id}`}
      nextHref={`/projects/${project.id}#lab`}
    />
  );
}

function CopyCode({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="relative mt-2">
      <pre tabIndex={0} className="overflow-x-auto rounded-lg border border-line px-3 py-2.5 pr-16 font-mono text-[12.5px] leading-relaxed" style={{ background: "var(--code-bg)" }}>
        {code}
      </pre>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          } catch {
            /* clipboard blocked: the code is still selectable */
          }
        }}
        className="absolute right-2 top-2 rounded-md border border-line bg-surface px-2 py-0.5 text-xs font-semibold hover:border-line-strong"
      >
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function ProjectDetail({ project }: { project: Project }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const done = hydrated && !!p.lessons[`project-${project.id}`];
  const ticked = new Set(hydrated ? (p.labs?.[project.id] ?? []) : []);
  const steps = project.steps.filter((s) => s.type !== "concept");

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/projects" className="text-sm text-muted underline-offset-2 hover:underline">
          All projects
        </Link>
        <h1 className="mt-1 text-[2rem] font-bold leading-tight">{project.title}</h1>
        <p className="mt-2 max-w-[66ch] text-[17px] italic">&ldquo;{project.question}&rdquo;</p>
        <p className="mt-2 max-w-[66ch] text-muted">{project.summary}</p>
        <p className="mt-1 text-sm text-muted">Tables: {project.tables.join(", ")}</p>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="steps-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="steps-h" className="text-xl font-bold">
            1. Graded steps
          </h2>
          <Link href={`/project/${project.id}`} className="rounded-xl bg-ink px-5 py-2.5 font-semibold text-surface">
            {done ? "Do the steps again" : "Start the project"}
          </Link>
        </div>
        <ol className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {steps.map((s, i) => {
            const lang = langOf(s.id);
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="w-5 shrink-0 tabular-nums text-muted">{i + 1}</span>
                <LangMark lang={lang} size={22} />
                <span className="min-w-0 flex-1">
                  {project.stepTitles[s.id]}
                  <span className="text-muted"> · {LANG_META[lang].label}</span>
                </span>
                {done && <IconCheck size={16} className="shrink-0 text-good" />}
              </li>
            );
          })}
        </ol>
        <p className="text-sm text-muted">What you&rsquo;ll have: {project.outcome}</p>
      </section>

      <section id="lab" className="flex scroll-mt-20 flex-col gap-3" aria-labelledby="lab-h">
        <div>
          <h2 id="lab-h" className="text-xl font-bold">
            2. Build it in Power BI Desktop
          </h2>
          <p className="max-w-[66ch] text-sm text-muted">
            Download the workbook from the <Link href="/dataset" className="underline underline-offset-2">Dataset</Link> page and work through the checklist. Where a target is shown, your card should show the same number. Ticks are saved with your progress.
          </p>
        </div>
        <ol className="flex flex-col gap-2">
          {project.lab.map((item, i) => {
            const on = ticked.has(i);
            return (
              <li key={i} className={`rounded-xl border bg-surface p-4 ${on ? "border-good/50" : "border-line"}`}>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={on} onChange={() => toggleLabItem(project.id, i)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--good)]" />
                  <span className="min-w-0 flex-1 text-[15px]">
                    <span className={on ? "text-muted line-through decoration-1" : ""}>{inline(item.text)}</span>
                    {item.target && (
                      <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2 rounded-lg bg-sunk px-3 py-1.5 text-sm no-underline">
                        <span className="text-muted">Target · {item.target.label}</span>
                        <span className="font-display text-lg font-bold tabular-nums">{formatTarget(item.target)}</span>
                      </span>
                    )}
                  </span>
                </label>
                {item.code && <CopyCode code={item.code} />}
              </li>
            );
          })}
        </ol>
        {hydrated && ticked.size === project.lab.length && <p className="font-semibold text-good">Lab complete. You&rsquo;ve built this in Power BI Desktop.</p>}
      </section>
    </div>
  );
}
