import { expect, test } from "vitest";
import { execFileSync } from "node:child_process";
import { python } from "@/content/python";
import { TABLES } from "@/lib/data/model";
import { gradeOutputs, toCell } from "@/lib/engines/pure";
import type { RunOutput } from "@/lib/engines/types";

function csv(name: string) {
  const t = TABLES.find((x) => x.name === name)!;
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "boolean" ? (v ? "True" : "False") : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [t.columns.map((c) => c.name).join(","), ...t.rows.map((r) => t.columns.map((c) => esc(r[c.name])).join(","))].join("\n");
}

test("every Python exercise runs and grades", () => {
  const tables = Object.fromEntries(TABLES.map((t) => [t.name, { csv: csv(t.name), dates: t.columns.filter((c) => c.type === "date").map((c) => c.name), bools: t.columns.filter((c) => c.type === "bool").map((c) => c.name) }]));
  const exs = python.units.flatMap((u) => u.lessons.flatMap((l) => l.exercises)).filter((e) => e.type === "code");
  const jobs = exs.flatMap((e) => (e.type === "code" ? [{ code: e.solution, dataset: e.check.dataset ?? "Sales", check: e.check.chartCheck }, { code: e.starter, dataset: e.check.dataset ?? "Sales", check: e.check.chartCheck }] : []));
  const out = JSON.parse(execFileSync("python3", ["tests/py_harness.py"], { input: JSON.stringify({ tables, jobs }), maxBuffer: 64 << 20 }).toString());
  const toRun = (r: { ok: boolean; error?: string; check?: string | null; result?: { kind: string; columns?: string[]; rows?: unknown[][]; value?: unknown } | null }): RunOutput => {
    if (!r.ok) return { ok: false, error: r.error };
    const checkError = r.check ?? undefined;
    if (r.result?.kind === "table") return { ok: true, checkError, table: { columns: r.result.columns!, rows: r.result.rows!.map((x) => x.map(toCell)) } };
    if (r.result?.kind === "value") return { ok: true, checkError, table: { columns: ["result"], rows: [[toCell(r.result.value)]] } };
    return { ok: true, checkError };
  };
  exs.forEach((e, i) => {
    if (e.type !== "code") return;
    const ref = toRun(out[i * 2]);
    expect(ref.ok, `${e.id} reference: ${ref.error}`).toBe(true);
    if (e.check.runOnly) {
      expect(out[i * 2].plot, `${e.id} draws a plot`).toBe(true);
      if (e.check.chartCheck) {
        expect(ref.checkError, `${e.id} reference chart check`).toBeUndefined();
        const g = gradeOutputs("python", e.solution, ref, ref, e.check, e.solution);
        expect(g.pass, `${e.id} self: ${g.message}`).toBe(true);
        const st = toRun(out[i * 2 + 1]);
        expect(gradeOutputs("python", e.starter, st, ref, e.check, e.solution).pass, `${e.id} starter must fail`).toBe(false);
      }
      return;
    }
    expect(ref.table?.rows.length, `${e.id} rows`).toBeGreaterThan(0);
    const sg = gradeOutputs("python", e.solution, ref, ref, e.check, e.solution); expect(sg.pass, `${e.id} self: ${sg.message} ${JSON.stringify(ref.table).slice(0,300)}`).toBe(true);
    const st = toRun(out[i * 2 + 1]);
    expect(gradeOutputs("python", e.starter, st, ref, e.check, e.solution).pass, `${e.id} starter must fail`).toBe(false);
  });
});
