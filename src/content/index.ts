import { dax } from "./dax";
import { m } from "./m";
import { sql } from "./sql";
import { python } from "./python";
import { r } from "./r";
import type { Course, ExerciseWithId, Lesson, Unit } from "./types";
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
  return hit && exercise ? { course: hit.course, lesson: hit.lesson, exercise } : undefined;
}
