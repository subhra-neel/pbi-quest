import { describe, expect, test } from "vitest";
import { createRequire } from "node:module";
import { COURSES } from "@/content";
import { gradeOutputs, runDaxPure, runMPure, toCell } from "@/lib/engines/pure";
import { createDatabase, runSqlOn, type SqlStatic } from "@/lib/engines/sql/core";
import type { RunOutput } from "@/lib/engines/types";

const require = createRequire(import.meta.url);
let SQL: SqlStatic;

async function run(lang: string, code: string, check: object): Promise<RunOutput> {
  if (lang === "dax") return runDaxPure(code, check);
  if (lang === "m") return runMPure(code);
  if (lang === "sql") {
    if (!SQL) SQL = await require("sql.js")();
    const db = createDatabase(SQL);
    try {
      const r = runSqlOn(db, code);
      return { ok: true, table: { columns: r.columns, rows: r.rows.map((x) => x.map(toCell)) } };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    } finally {
      db.close();
    }
  }
  throw new Error("not run here");
}

for (const course of COURSES) {
  describe(course.name, () => {
    for (const u of course.units) {
      for (const l of u.lessons) {
        test(`${l.id} ${l.title}`, async () => {
          expect(l.exercises.length).toBeGreaterThan(2);
          for (const ex of l.exercises) {
            if (ex.type === "mcq") {
              expect(ex.answer, ex.id).toBeLessThan(ex.options.length);
            } else if (ex.type === "fill") {
              const blanks = ex.template.split("___").length - 1;
              expect(blanks, ex.id).toBe(ex.answers.length);
              if (ex.bank) for (const a of ex.answers) expect(ex.bank.some((b) => a.includes(b)), `${ex.id} bank has answer`).toBe(true);
            } else if (ex.type === "code" && ["dax", "m", "sql"].includes(course.lang)) {
              const ref = await run(course.lang, ex.solution, ex.check);
              expect(ref.ok, `${ex.id} reference: ${ref.error}`).toBe(true);
              if (!ex.check.runOnly) {
                expect(ref.table && ref.table.rows.length > 0, `${ex.id} reference returns rows`).toBe(true);
                const self = gradeOutputs(course.lang, ex.solution, ref, ref, ex.check, ex.solution);
                expect(self.pass, `${ex.id} self-grade: ${self.message}`).toBe(true);
                const starter = await run(course.lang, ex.starter, ex.check);
                const sg = gradeOutputs(course.lang, ex.starter, starter, ref, ex.check, ex.solution);
                expect(sg.pass, `${ex.id} starter should not pass`).toBe(false);
              }
            }
          }
        });
      }
    }
  });
}
