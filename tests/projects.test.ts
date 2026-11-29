import { describe, expect, test } from "vitest";
import { createRequire } from "node:module";
import { PROJECTS } from "@/content";
import { formatTarget } from "@/content/project-types";
import { gradeOutputs, runDaxPure, runMPure, toCell } from "@/lib/engines/pure";
import { createDatabase, runSqlOn, type SqlStatic } from "@/lib/engines/sql/core";
import type { CheckSpec, RunOutput } from "@/lib/engines/types";

const require = createRequire(import.meta.url);
let SQL: SqlStatic;

async function run(lang: string, code: string, check: CheckSpec): Promise<RunOutput> {
  if (lang === "dax") return runDaxPure(code, check);
  if (lang === "m") return runMPure(code);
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

/** The number a lab target's measure returns, as a plain number. */
export function labValue(t: { dax: string; measure: string; slicers?: CheckSpec["dax"] extends infer D ? (D extends { slicers?: infer S } ? S : never) : never }): number {
  const r = runDaxPure(t.dax, { dax: { mode: "measure", measures: [t.measure], rows: [], slicers: t.slicers, total: false } });
  if (!r.ok) throw new Error(r.error);
  const cell = r.table!.rows[0][r.table!.columns.length - 1];
  return typeof cell === "number" ? cell : Number(String(cell).replace(/[,%]/g, ""));
}

for (const p of PROJECTS) {
  describe(`Project: ${p.title}`, () => {
    test("step ids carry their language", () => {
      expect(p.steps.length).toBeGreaterThan(4);
      for (const s of p.steps) expect(["dax", "m", "sql", "python", "r"]).toContain(s.id.split("-")[0]);
    });
    for (const ex of p.steps) {
      const lang = ex.id.split("-")[0];
      if (ex.type !== "code" || !["dax", "m", "sql"].includes(lang)) continue;
      test(`${ex.id} reference passes, starter fails`, async () => {
        const ref = await run(lang, ex.solution, ex.check);
        expect(ref.ok, `${ex.id} reference: ${ref.error}`).toBe(true);
        expect(ref.table && ref.table.rows.length > 0, `${ex.id} returns rows`).toBe(true);
        expect(gradeOutputs(lang as never, ex.solution, ref, ref, ex.check, ex.solution).pass).toBe(true);
        const st = await run(lang, ex.starter, ex.check);
        expect(gradeOutputs(lang as never, ex.starter, st, ref, ex.check, ex.solution).pass, `${ex.id} starter must fail`).toBe(false);
      });
    }
    for (const [i, item] of p.lab.entries()) {
      if (!item.target) continue;
      const t = item.target;
      test(`lab ${i + 1}: ${t.label} = ${formatTarget(t)}`, () => {
        const v = labValue(t as never);
        const shown = t.format === "percent" ? v * 100 : v;
        const want = t.format === "percent" ? t.expect * 100 : t.expect;
        expect(Math.abs(shown - want), `${t.label}: engine says ${v}`).toBeLessThan(0.5 * 10 ** -t.decimals + 1e-9);
      });
    }
  });
}
