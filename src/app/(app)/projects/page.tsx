"use client";
import Link from "next/link";
import { PROJECTS } from "@/content";
import { LangMark } from "@/components/lang-mark";
import { IconCheck } from "@/components/icons";
import { useHydrated, useProgress } from "@/lib/store";
import type { Lang } from "@/lib/engines/types";

const stepLangs = (ids: string[]) => [...new Set(ids.map((id) => id.split("-")[0] as Lang))];

export default function ProjectsPage() {
  const p = useProgress();
  const hydrated = useHydrated();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[2rem] font-bold">Projects</h1>
        <p className="max-w-[66ch] text-muted">
          Real business questions solved end to end, switching languages the way you would at work. Each project has graded steps here, then a checklist to rebuild it in Power BI Desktop with numbers to check against.
        </p>
      </div>
      <ol className="flex flex-col gap-4">
        {PROJECTS.map((pr) => {
          const done = hydrated && !!p.lessons[`project-${pr.id}`];
          const labDone = hydrated ? (p.labs?.[pr.id]?.length ?? 0) : 0;
          return (
            <li key={pr.id}>
              <Link href={`/projects/${pr.id}`} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5 hover:border-line-strong">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="text-xl font-bold">{pr.title}</h2>
                  <div className="flex items-center gap-1.5">
                    {stepLangs(pr.steps.map((s) => s.id)).map((l) => (
                      <LangMark key={l} lang={l} size={24} />
                    ))}
                  </div>
                </div>
                <p className="max-w-[70ch] text-[15px] italic">&ldquo;{pr.question}&rdquo;</p>
                <p className="max-w-[70ch] text-sm text-muted">{pr.summary}</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <span className={`flex items-center gap-1.5 font-semibold ${done ? "text-good" : ""}`}>
                    {done && <IconCheck size={16} />}
                    {done ? "Graded steps done" : `${pr.steps.length} graded steps`}
                  </span>
                  <span className="text-muted">
                    Desktop lab {labDone}/{pr.lab.length}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
