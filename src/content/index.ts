import { dax } from "./dax";
import { m } from "./m";
import { sql } from "./sql";
import { python } from "./python";
import { r } from "./r";
import { PROJECTS } from "./projects";
import type { Course, ExerciseWithId, Lesson, Unit } from "./types";
import type { Project } from "./project-types";
import type { Lang } from "@/lib/engines/types";

export const COURSES: Course[] = [dax, m, sql, python, r];

export function getCourse(lang: string): Course | undefined {
  return COURSES.find((c) => c.lang === lang);
}

export function findLesson(lessonId: string): { course: Course; unit: Unit; lesson: Lesson; index: number } | undefined {
  for (const course of COURSES) {
    let index = 0;
    for (const unit of course.units) {
      for (const lesson of unit.lessons) {
        if (lesson.id === lessonId) return { course, unit, lesson, index };
        index++;
      }
    }
  }
  return undefined;
}

export function allLessons(lang: Lang): Lesson[] {
  return getCourse(lang)?.units.flatMap((u) => u.lessons) ?? [];
}

export function findExercise(id: string): { course: Course; lesson: Lesson; exercise: ExerciseWithId } | undefined {
  const lessonId = id.replace(/-e\d+$/, "");
  const hit = findLesson(lessonId);
  const exercise = hit?.lesson.exercises.find((e) => e.id === id);
  if (hit && exercise) return { course: hit.course, lesson: hit.lesson, exercise };
  // Project steps ("dax-profit-s3") live outside the courses.
  for (const p of PROJECTS) {
    const step = p.steps.find((s) => s.id === id);
    const course = step && getCourse(id.split("-")[0]);
    if (step && course) return { course, lesson: { id: `project-${p.id}`, title: p.title, exercises: p.steps }, exercise: step };
  }
  return undefined;
}

export { PROJECTS };

export function getProject(id: string): Project | undefined {
  return PROJECTS.find((p) => p.id === id);
}

/** Every exercise in a language: course lessons plus project steps. */
export function exercisesForLang(lang: Lang): ExerciseWithId[] {
  const course = getCourse(lang);
  const fromCourse = course ? course.units.flatMap((u) => u.lessons.flatMap((l) => l.exercises)) : [];
  return [...fromCourse, ...PROJECTS.flatMap((p) => p.steps.filter((s) => s.id.startsWith(lang + "-")))];
}
