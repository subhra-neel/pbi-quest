/**
 * Synchronous runners (DAX, M) plus grading helpers. No browser APIs, so the
 * whole curriculum can be verified in tests.
 */
import type { Cell, CheckSpec, GradeResult, ResultTable, RunOutput } from "./types";
import { columnValues, DaxError, evaluateGrid, functionsInProgram, loadProgram, runQueries } from "./dax/engine";
import { evaluateVisual } from "./dax/visual";
import { MDuration, MError, MErrorCell, MFunction, MRecord, MTable, MType, runM, type MValue } from "./m/interpreter";

export function toCell(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return isNaN(v) ? "NaN" : v;
  if (typeof v === "string" || typeof v === "boolean") return v;
  if (v instanceof MDuration) return `${v.days} days`;
  if (v instanceof MErrorCell) return `Error: ${v.message}`;
  if (v instanceof MTable) return "[Table]";
  if (v instanceof MRecord) return "[Record]";
  if (v instanceof MFunction) return "[Function]";
  if (v instanceof MType) return `type ${v.name}`;
  if (Array.isArray(v)) return "[List]";
  return String(v);
}

export function runDaxPure(code: string, spec: CheckSpec): RunOutput {
  try {
    const run = loadProgram(code);
    const hasQuery = run.program.queries.length > 0;
    const d = spec.dax;
    if (hasQuery || d?.mode === "query") {
      if (!hasQuery) return { ok: false, error: "This is a DAX query exercise: start with EVALUATE, e.g. EVALUATE VALUES(Product[Category])." };
      const results = runQueries(run).map((r) => ({ columns: r.columns, rows: r.rows.map((x) => x.map(toCell)) }));
      return { ok: true, table: results[results.length - 1], extra: results.length > 1 ? results.slice(0, -1) : undefined };
    }
    if (d?.mode === "column") {
      const r = columnValues(run, d.column);
      return { ok: true, table: { columns: r.columns, rows: r.rows.map((x) => x.map(toCell)) } };
    }
    if (d?.mode === "visual") {
      const g = evaluateVisual(run, d);
      return { ok: true, table: { columns: g.columns, rows: g.rows.map((x) => x.map(toCell)) } };
    }
    if (d?.mode === "measure") {
      const g = evaluateGrid(run, d);
      return { ok: true, table: { columns: g.columns, rows: g.rows.map((x) => x.map(toCell)), totalRow: g.totalRow?.map(toCell) } };
    }
    // Free play: show every defined measure as a card, plus by Category.
    const measures = run.definitions.filter((x) => x.kind === "measure").map((x) => x.name);
    const columns = run.definitions.filter((x) => x.kind === "column");
    if (measures.length) {
      const g = evaluateGrid(run, { measures, rows: ["Product[Category]"], total: true });
      return { ok: true, table: { columns: g.columns, rows: g.rows.map((x) => x.map(toCell)), totalRow: g.totalRow?.map(toCell) } };
    }
    if (columns.length) {
      const c = columns[columns.length - 1];
      const r = columnValues(run, `${c.kind === "column" ? c.table : ""}[${c.name}]`);
      return { ok: true, table: { columns: r.columns, rows: r.rows.slice(0, 50).map((x) => x.map(toCell)) } };
    }
    return { ok: false, error: "Nothing to show yet. Define a measure (Total = SUM(Sales[Quantity])) or write a query (EVALUATE ...)." };
  } catch (e) {
    if (e instanceof DaxError) return { ok: false, error: e.message };
    return { ok: false, error: "Something went wrong: " + (e as Error).message };
  }
}

export function runMPure(code: string): RunOutput {
  try {
    const out = runM(code);
    if (out.kind === "table") return { ok: true, table: { columns: out.columns, rows: out.rows.map((r) => r.map(toCell)) } };
    if (out.kind === "list") return { ok: true, table: { columns: ["List"], rows: out.items.map((v) => [toCell(v)]) } };
    if (out.kind === "record") return { ok: true, table: { columns: out.names, rows: [out.values.map((v: MValue) => toCell(v))] } };
    return { ok: true, table: { columns: ["Value"], rows: [[toCell(out.value)]] } };
  } catch (e) {
    if (e instanceof MError) return { ok: false, error: e.message };
    return { ok: false, error: "Something went wrong: " + (e as Error).message };
  }
}

// --------------------------------------------------------------------------
// Comparing results
// --------------------------------------------------------------------------

function norm(v: Cell): string {
  if (v === null || v === "" || v === "NaN" || v === "NA") return "∅";
  if (typeof v === "boolean") return v ? "b:1" : "b:0";
  if (typeof v === "number") {
    if (!isFinite(v)) return "∅";
    return "n:" + (Math.round(v * 1e4) / 1e4).toString();
  }
  let s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}([T ]00:00:00(\.000)?Z?)?$/.test(s)) s = s.slice(0, 10);
  if (/^-?\d+(\.\d+)?$/.test(s)) return "n:" + (Math.round(Number(s) * 1e4) / 1e4).toString();
  if (s === "TRUE" || s === "True" || s === "true") return "b:1";
  if (s === "FALSE" || s === "False" || s === "false") return "b:0";
  return "s:" + s;
}

const normName = (s: string) => s.replace(/^.*\[(.+)\]$/, "$1").replace(/[\s_.]/g, "").toLowerCase();

export function compareTables(user: ResultTable, expected: ResultTable, opts: { ordered?: boolean; ignoreColumnNames?: boolean } = {}): { pass: boolean; message: string; details: string[] } {
  const details: string[] = [];
  if (!opts.ignoreColumnNames) {
    const u = user.columns.map(normName);
    const e = expected.columns.map(normName);
    const missing = expected.columns.filter((_, i) => !u.includes(e[i]));
    const extra = user.columns.filter((_, i) => !e.includes(u[i]));
    if (missing.length || extra.length) {
      if (missing.length) details.push(`Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`);
      if (extra.length) details.push(`Unexpected column${extra.length > 1 ? "s" : ""}: ${extra.join(", ")}`);
      return { pass: false, message: "The columns don't match yet.", details };
    }
  } else if (user.columns.length !== expected.columns.length) {
    return { pass: false, message: `Expected ${expected.columns.length} column(s), got ${user.columns.length}.`, details };
  }
  // Reorder user columns to match the expected order.
  const order = opts.ignoreColumnNames
    ? expected.columns.map((_, i) => i)
    : expected.columns.map((c) => user.columns.map(normName).indexOf(normName(c)));
  const pick = (r: Cell[]) => order.map((i) => norm(r[i] ?? null)).join("\u0001");
  const ur = user.rows.map(pick);
  const er = expected.rows.map((r) => r.map((c) => norm(c)).join("\u0001"));
  if (ur.length !== er.length) {
    return { pass: false, message: `Expected ${er.length} row${er.length === 1 ? "" : "s"}, but your result has ${ur.length}.`, details };
  }
  if (opts.ordered) {
    for (let i = 0; i < er.length; i++) {
      if (ur[i] !== er[i]) {
        return { pass: false, message: `Row ${i + 1} is different${ur.slice().sort().join() === er.slice().sort().join() ? " — the values are right but the order isn't" : ""}.`, details };
      }
    }
  } else {
    const a = [...ur].sort();
    const b = [...er].sort();
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        const firstBad = er.findIndex((r) => !ur.includes(r));
        return { pass: false, message: `Some values are different${firstBad >= 0 ? ` (first mismatch near expected row ${firstBad + 1})` : ""}.`, details };
      }
    }
  }
  if (expected.totalRow) {
    const ut = user.totalRow ? pick(user.totalRow) : "";
    const et = expected.totalRow.map((c) => norm(c)).join("\u0001");
    if (ut !== et) return { pass: false, message: "Every row matches, but the Total row is different. Think about what filter context the total is evaluated in.", details };
  }
  return { pass: true, message: "Matches the expected result.", details };
}

/** Keyword / function usage checks shared by all languages. */
/** DAX words that aren't function calls, so they're found in the text instead. */
const DAX_KEYWORDS = new Set(["VAR", "RETURN", "DEFINE", "EVALUATE", "MEASURE", "ASC", "DESC", "ROWS", "COLUMNS", "HIGHESTPARENT", "LOWESTPARENT", "REL", "ABS", "BOTH", "NONE", "ONEWAY"]);

export function usageProblems(lang: string, code: string, spec: CheckSpec): string[] {
  const problems: string[] = [];
  let used: Set<string> | null = null;
  if (lang === "dax") {
    try {
      used = functionsInProgram(code);
    } catch {
      used = null;
    }
  }
  const stripped = code.replace(/\/\/[^\n]*|--[^\n]*|#[^\n]*/g, "");
  const has = (kw: string) => {
    if (used && /^[A-Z0-9.]+$/.test(kw) && !DAX_KEYWORDS.has(kw)) return used.has(kw.toUpperCase());
    const re = new RegExp(`(^|[^A-Za-z0-9_])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9_]|$)`, /^[a-z]/.test(kw) ? "" : "i");
    return re.test(stripped);
  };
  for (const k of spec.mustUse ?? []) if (!has(k)) problems.push(`Use ${k} in your answer — that's the skill this exercise practises.`);
  for (const k of spec.mustNotUse ?? []) if (has(k)) problems.push(`Try it without ${k} this time.`);
  return problems;
}

export function gradeOutputs(lang: string, code: string, user: RunOutput, expected: RunOutput, spec: CheckSpec, referenceCode: string): GradeResult {
  if (!user.ok) return { pass: false, message: user.error ?? "Your code didn't run.", user, expected };
  if (user.checkError) return { pass: false, message: user.checkError, user, expected };
  const problems = usageProblems(lang, code, spec);
  if (spec.runOnly) {
    if (problems.length) return { pass: false, message: problems[0], user, expected };
    return { pass: true, message: spec.chartCheck ? "Your chart passes every check." : "Ran successfully.", user, expected };
  }
  if (!expected.ok) return { pass: false, message: "The reference solution failed to run (" + expected.error + "). This is a bug in the lesson.", user, expected };
  if (spec.output === "text") {
    const a = (user.text ?? "").trim().replace(/\s+/g, " ");
    const b = (expected.text ?? "").trim().replace(/\s+/g, " ");
    if (a !== b) return { pass: false, message: "The printed output isn't what was expected.", user, expected };
  } else {
    if (!user.table) {
      const v = spec.resultVar ?? "result";
      return { pass: false, message: lang === "python" || lang === "r" ? `Store your answer in a variable called ${v}.` : "Your code didn't produce a table.", user, expected };
    }
    const ordered = spec.ordered ?? /ORDER\s+BY|Table\.Sort|sort_values|order\(|arrange\(/i.test(referenceCode);
    const c = compareTables(user.table, expected.table!, { ordered, ignoreColumnNames: spec.ignoreColumnNames });
    if (!c.pass) return { pass: false, message: c.message, details: c.details, user, expected };
  }
  if (problems.length) return { pass: false, message: `Right result! ${problems[0]}`, user, expected };
  return { pass: true, message: "Correct!", user, expected };
}
