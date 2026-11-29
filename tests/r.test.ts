import { expect, test } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { r } from "@/content/r";
import { TABLES } from "@/lib/data/model";
import { gradeOutputs } from "@/lib/engines/pure";
import { parseCsv, rCell, rCheckCode, rFinishCode, rLoadCode, rPackagesFor, rSetupCode, tableCsv } from "@/lib/engines/r-scripts";
import { GG_PREP } from "@/content/r-ggplot";
import type { RunOutput } from "@/lib/engines/types";

const RUNNER = "/tmp/claude-0/webrtest/runner.mjs";

test.skipIf(!existsSync(RUNNER))("every R exercise runs and grades (webR)", () => {
  const exs = r.units.flatMap((u) => u.lessons.flatMap((l) => l.exercises)).filter((e) => e.type === "code");
  const jobs = exs.flatMap((e) =>
    e.type === "code"
      ? [e.solution, e.starter].map((codeText) =>
          // ggplot2 can't be installed here: syntax-check the full submitted code (with its chart check) instead.
          rPackagesFor(e.solution).length
            ? { parseOnly: true, code: `${codeText}\n${rCheckCode(e.check.chartCheck ?? "")}` }
            : { code: codeText, setup: rSetupCode(e.check.dataset ?? "Sales", "result"), finish: rFinishCode("result"), check: e.check.chartCheck ? rCheckCode(e.check.chartCheck) : undefined },
        )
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
    if (rPackagesFor(e.solution).length) {
      expect(toRun(out[i * 2 + 1]).ok, `${e.id} starter parses`).toBe(true);
      expect(e.check.chartCheck && e.check.runOnly, `${e.id} package exercises are chart-checked`).toBeTruthy();
      return;
    }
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

test.skipIf(!existsSync(RUNNER))("ggplot2 lesson data prep runs on the real tables (webR)", () => {
  const cases: { prep: keyof typeof GG_PREP; dataset: string; result: string; expect: (row: string[]) => void }[] = [
    { prep: "cats", dataset: "Sales", result: "data.frame(n = nrow(cats), top = cats$Category[which.max(cats$Revenue)])", expect: (r) => expect(r).toEqual(["4", "Bikes"]) },
    { prep: "prods", dataset: "Sales", result: "data.frame(n = nrow(prods), top = prods$Product[which.max(prods$Revenue)])", expect: (r) => expect(r).toEqual(["12", "City Bike"]) },
    { prep: "variance", dataset: "Expenses", result: "data.frame(n = nrow(v), over = paste(sort(v$Account[v$Variance > 0]), collapse = '|'))", expect: (r) => expect(r).toEqual(["8", "Bank fees|Marketing"]) },
    { prep: "cash", dataset: "CashTransactions", result: "data.frame(date = inherits(d$TxnDate, 'Date'), low = round(low$Balance), when = format(low$TxnDate))", expect: (r) => expect(r).toEqual(["TRUE", "1224", "2024-05-14"]) },
    { prep: "monthly", dataset: "Sales", result: "data.frame(cats = length(unique(mc$Category)), months = length(unique(mc$Month)))", expect: (r) => expect(r).toEqual(["4", "12"]) },
  ];
  const file = "/tmp/claude-0/r-prep-jobs.json";
  writeFileSync(file, JSON.stringify({ csv: Object.fromEntries(TABLES.map((t) => [t.name, tableCsv(t.name)])), load: rLoadCode(), jobs: cases.map((c) => ({ code: `${GG_PREP[c.prep]}\nresult <- ${c.result}`, setup: rSetupCode(c.dataset, "result"), finish: rFinishCode("result") })) }));
  const out = JSON.parse(execFileSync("node", [RUNNER, file], { cwd: "/tmp/claude-0/webrtest", maxBuffer: 64 << 20 }).toString());
  cases.forEach((c, i) => {
    expect(out[i].ok, `${c.prep}: ${out[i].error}`).toBe(true);
    c.expect(parseCsv(out[i].csv.trimEnd())[1]);
  });
}, 120000);

test.skipIf(!existsSync(RUNNER))("a crashing chart check is reported as a checker problem, not a learner mistake (webR)", () => {
  const file = "/tmp/claude-0/r-chk-jobs.json";
  const job = (check: string) => ({ code: "x <- 1", setup: rSetupCode("Sales", "result"), finish: rFinishCode("result"), check: rCheckCode(check) });
  writeFileSync(file, JSON.stringify({ csv: Object.fromEntries(TABLES.map((t) => [t.name, tableCsv(t.name)])), load: rLoadCode(), jobs: [job('.pbi_expect(x == 2, "x should be 2")'), job("no_such_function()"), job(".pbi_expect(x == 1, 'fine')")] }));
  const out = JSON.parse(execFileSync("node", [RUNNER, file], { cwd: "/tmp/claude-0/webrtest", maxBuffer: 64 << 20 }).toString());
  expect(out[0].chk).toBe("x should be 2");
  expect(out[1].chk).toMatch(/^The checker couldn't read your chart/);
  expect(out[2].chk).toBe("");
}, 120000);
