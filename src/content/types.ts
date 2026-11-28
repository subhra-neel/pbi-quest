import type { CheckSpec, Lang } from "@/lib/engines/types";

export type Exercise =
  | { type: "concept"; title: string; body: string; analogy?: string; code?: string; tip?: string }
  | { type: "mcq"; prompt: string; code?: string; options: string[]; answer: number; explain: string }
  | { type: "fill"; prompt: string; template: string; answers: string[][]; bank?: string[]; explain: string }
  | { type: "arrange"; prompt: string; tokens: string[]; distractors: string[]; explain: string }
  | { type: "match"; prompt: string; pairs: [string, string][] }
  | {
      type: "code";
      prompt: string;
      starter: string;
      solution: string;
      check: CheckSpec;
      hints: string[];
      explain?: string;
    };

export type ExerciseWithId = Exercise & { id: string };

export interface Lesson {
  id: string;
  title: string;
  exercises: ExerciseWithId[];
}

export interface Unit {
  id: string;
  title: string;
  summary: string;
  lessons: Lesson[];
}

export interface Course {
  lang: Lang;
  name: string;
  short: string;
  tagline: string;
  where: string; // where this language lives in Power BI
  units: Unit[];
}

// ---------------------------------------------------------------------------
// Authoring helpers keep the lesson files compact and readable.
// ---------------------------------------------------------------------------

export const concept = (title: string, body: string, extra: { analogy?: string; code?: string; tip?: string } = {}): Exercise => ({
  type: "concept",
  title,
  body,
  ...extra,
});

export const mcq = (prompt: string, options: string[], answer: number, explain: string, code?: string): Exercise => ({
  type: "mcq",
  prompt,
  options,
  answer,
  explain,
  code,
});

/** Template blanks are written as ___ ; each blank lists its accepted answers. */
export const fill = (prompt: string, template: string, answers: (string | string[])[], explain: string, bank?: string[]): Exercise => ({
  type: "fill",
  prompt,
  template,
  answers: answers.map((a) => (Array.isArray(a) ? a : [a])),
  explain,
  bank,
});

export const arrange = (prompt: string, tokens: string[], distractors: string[], explain: string): Exercise => ({
  type: "arrange",
  prompt,
  tokens,
  distractors,
  explain,
});

export const match = (prompt: string, pairs: [string, string][]): Exercise => ({ type: "match", prompt, pairs });

export const code = (x: { prompt: string; starter?: string; solution: string; check?: CheckSpec; hints?: string[]; explain?: string }): Exercise => ({
  type: "code",
  prompt: x.prompt,
  starter: x.starter ?? "",
  solution: x.solution,
  check: x.check ?? {},
  hints: x.hints ?? [],
  explain: x.explain,
});

type LessonDraft = { title: string; exercises: Exercise[] };
type UnitDraft = { title: string; summary: string; lessons: LessonDraft[] };

export function buildCourse(meta: Omit<Course, "units">, units: UnitDraft[]): Course {
  return {
    ...meta,
    units: units.map((u, ui) => {
      const unitId = `${meta.lang}-u${ui + 1}`;
      return {
        id: unitId,
        title: u.title,
        summary: u.summary,
        lessons: u.lessons.map((l, li) => {
          const lessonId = `${unitId}-l${li + 1}`;
          return {
            id: lessonId,
            title: l.title,
            exercises: l.exercises.map((e, ei) => ({ ...e, id: `${lessonId}-e${ei + 1}` })),
          };
        }),
      };
    }),
  };
}

export const unit = (title: string, summary: string, lessons: LessonDraft[]): UnitDraft => ({ title, summary, lessons });
export const lesson = (title: string, exercises: Exercise[]): LessonDraft => ({ title, exercises });
