import { expect, test } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { r } from "@/content/r";
import { TABLES } from "@/lib/data/model";
import { gradeOutputs } from "@/lib/engines/pure";
import { parseCsv, rCell, rCheckCode, rFinishCode, rLoadCode, rSetupCode, tableCsv } from "@/lib/engines/r-scripts";
import type { RunOutput } from "@/lib/engines/types";

const RUNNER = "/tmp/claude-0/webrtest/runner.mjs";

test.skipIf(!existsSync(RUNNER))("every R exercise runs and grades (webR)", () => {
  const exs = r.units.flatMap((u) => u.lessons.flatMap((l) => l.exercises)).filter((e) => e.type === "code");
  const jobs = exs.flatMap((e) =>
    e.type === "code"
      ? [e.solution, e.starter].map((codeText) => ({ code: codeText, setup: rSetupCode(e.check.dataset ?? "Sales", "result"), finish: rFinishCode("result"), check: e.check.chartCheck ? rCheckCode(e.check.chartCheck) : undefined }))
      : [],
  );
  const file = "/tmp/claude-0/r-jobs.json";
  writeFileSync(file, JSON.stringify({ csv: Object.fromEntries(TABLES.map((t) => [t.name, tableCsv(t.name)])), load: rLoadCode(), jobs }));
  const out = JSON.parse(execFileSync("node", [RUNNER, file], { cwd: "/tmp/claude-0/webrtest", maxBuffer: 64 << 20 }).toString());
  const toRun = (o: { ok: boolean; error?: string; csv: string | null; txt: string | null; chk?: string | null }): RunOutput => {
    if (!o.ok) return { ok: false, error: o.error };
    if (o.chk) return { ok: true, checkError: o.chk };
    if (o.csv) {
      const rows = parseCsv(o.csv.trimEnd());
      return { ok: true, table: { columns: rows[0], rows: rows.slice(1).map((x) => x.map(rCell)) } };
    }
    if (o.txt) return { ok: true, table: { columns: ["result"], rows: [[rCell(o.txt.trim())]] } };
    return { ok: true };
  };
  exs.forEach((e, i) => {
    if (e.type !== "code") return;
    const ref = toRun(out[i * 2]);
    expect(ref.ok, `${e.id} reference: ${ref.error}`).toBe(true);
    if (e.check.runOnly) {
      if (e.check.chartCheck) {
        expect(ref.checkError, `${e.id} reference chart check`).toBeUndefined();
        const g = gradeOutputs("r", e.solution, ref, ref, e.check, e.solution);
        expect(g.pass, `${e.id} self: ${g.message}`).toBe(true);
        const st = toRun(out[i * 2 + 1]);
        expect(gradeOutputs("r", e.starter, st, ref, e.check, e.solution).pass, `${e.id} starter must fail`).toBe(false);
      }
      return;
    }
    expect(ref.table?.rows.length, `${e.id} rows`).toBeGreaterThan(0);
    const sg = gradeOutputs("r", e.solution, ref, ref, e.check, e.solution);
    expect(sg.pass, `${e.id} self: ${sg.message}`).toBe(true);
    const st = toRun(out[i * 2 + 1]);
    expect(gradeOutputs("r", e.starter, st, ref, e.check, e.solution).pass, `${e.id} starter must fail`).toBe(false);
  });
}, 180000);
