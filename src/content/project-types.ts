import type { Exercise, ExerciseWithId } from "./types";
import type { Lang } from "@/lib/engines/types";

/** A number to check in Power BI Desktop, computed by a DAX measure (tests confirm it). */
export interface LabTarget {
  /** What the learner should see, e.g. "Net Revenue for 2024". */
  label: string;
  /** Measure definitions (DAX), including any the target measure depends on. */
  dax: string;
  measure: string;
  slicers?: { column: string; values: (string | number | boolean)[] }[];
  expect: number;
  format: "number" | "percent";
  decimals: number;
}

export interface LabItem {
  text: string;
  /** Optional code to paste (shown in a copyable block). */
  code?: string;
  target?: LabTarget;
}

export interface Project {
  id: string;
  title: string;
  /** The business question, in the owner's words. */
  question: string;
  summary: string;
  /** What you'll have at the end. */
  outcome: string;
  tables: string[];
  steps: ExerciseWithId[];
  /** Short titles for the outline, keyed by step id. */
  stepTitles: Record<string, string>;
  lab: LabItem[];
}

export type ProjectDraft = Omit<Project, "steps" | "stepTitles"> & { steps: { lang: Lang; title: string; ex: Exercise }[] };

/** Step ids start with their language ("dax-profit-s3"), which the player uses to pick the engine. */
export function buildProject(p: ProjectDraft): Project {
  const steps = p.steps.map((s, i) => ({ ...s.ex, id: `${s.lang}-${p.id}-s${i + 1}` }));
  return { ...p, steps, stepTitles: Object.fromEntries(p.steps.map((s, i) => [steps[i].id, s.title])) };
}

export function formatTarget(t: Pick<LabTarget, "expect" | "format" | "decimals">): string {
  const v = t.format === "percent" ? t.expect * 100 : t.expect;
  const s = v.toLocaleString("en-US", { minimumFractionDigits: t.decimals, maximumFractionDigits: t.decimals });
  return t.format === "percent" ? `${s}%` : s;
}
