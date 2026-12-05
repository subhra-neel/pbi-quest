"use client";
/**
 * Automatic problem reports. When a lesson fails in a way that's the lesson's
 * fault (its reference solution errors, its chart checker crashes, an engine
 * or package won't load), a short report is written to Supabase table
 * pbi_lesson_issues. Insert-only: nobody can read reports from the app.
 */
import { getSupabase } from "@/lib/supabase/client";
import type { CheckSpec, GradeResult } from "@/lib/engines/types";

export type IssueKind = "reference-failed" | "checker-error" | "engine-failed" | "selftest-failed" | "app-crash";

const sent = new Set<string>();
const APP_VERSION = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 12);

export function reportIssue(exerciseId: string, kind: IssueKind, message: string) {
  const key = `${exerciseId}|${kind}|${message}`;
  if (sent.has(key)) return;
  sent.add(key);
  const sb = getSupabase();
  if (!sb) return;
  void sb
    .from("pbi_lesson_issues")
    .insert({
      exercise_id: exerciseId.slice(0, 80),
      kind,
      message: message.slice(0, 2000),
      app_version: APP_VERSION,
      user_agent: typeof navigator === "undefined" ? null : navigator.userAgent.slice(0, 400),
    })
    .then(
      () => {},
      () => {},
    );
}

/** Messages that mean the engine or a package couldn't load, not that the learner's code is wrong. */
export function isEngineFailure(msg: string | undefined) {
  return !!msg && /Couldn't load|Couldn't install|Check your connection/i.test(msg);
}

/** Decide whether a graded attempt points at a broken lesson, and report it if so. */
export function reportGrade(exerciseId: string, g: GradeResult, spec: CheckSpec) {
  if (isEngineFailure(g.user?.error)) return reportIssue(exerciseId, "engine-failed", g.user!.error!);
  if (!spec.runOnly && g.expected && !g.expected.ok && g.user?.ok) return reportIssue(exerciseId, "reference-failed", g.expected.error ?? "reference solution failed");
  const ce = g.user?.checkError;
  if (ce && /checker couldn't read|chart check didn't run/i.test(ce)) return reportIssue(exerciseId, "checker-error", ce);
}
