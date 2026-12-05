/**
 * Synchronous runners (DAX, M) plus grading helpers. No browser APIs, so the
 * whole curriculum can be verified in tests.
 */
import type { Cell, CheckSpec, GradeResult, Lang, ResultTable, RunOutput } from "./types";
import { diagnoseTables, explainError } from "./feedback";
import { lookupFn } from "@/lib/function-docs";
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

export function compareTables(
  user: ResultTable,
  expected: ResultTable,
  opts: { ordered?: boolean; ignoreColumnNames?: boolean; lang?: Lang } = {},
): { pass: boolean; message: string; details: string[]; tips: string[] } {
  const d = diagnoseTables(user, expected, opts);
  return { ...d, details: [...new Set(d.details)], tips: [...new Set(d.tips)] };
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
  for (const k of spec.mustUse ?? []) if (!has(k)) problems.push(`Use ${k} in your answer: that's the skill this exercise practises.`);
  for (const k of spec.mustNotUse ?? []) if (has(k)) problems.push(`Try it without ${k} this time.`);
  return problems;
}

/** Signature help for the keywords an exercise requires but the answer doesn't use. */
function usageTips(lang: string, code: string, spec: CheckSpec): string[] {
  const tips: string[] = [];
  for (const k of spec.mustUse ?? []) {
    if (usageProblems(lang, code, { mustUse: [k] }).length === 0) continue;
    const d = lookupFn(lang as Lang, k.replace(/\(.*$/, ""));
    tips.push(d ? `\`${d.signature}\`: ${d.description}` : `Rewrite the part of your answer that does this job so it uses ${k}. The lesson's concept card shows the pattern.`);
  }
  return tips;
}

export function gradeOutputs(lang: string, code: string, user: RunOutput, expected: RunOutput, spec: CheckSpec, referenceCode: string): GradeResult {
  if (!user.ok) return { pass: false, message: user.error ?? "Your code didn't run.", tips: user.tips ?? explainError(lang as Lang, user.error ?? "", code), user, expected };
  if (user.checkError)
    return {
      pass: false,
      message: user.checkError,
      tips: ["The chart was drawn, but it doesn't meet the brief yet. Re-read the prompt for the chart type, colours, labels and title it asks for, then compare it with the picture of your result."],
      user,
      expected,
    };
  const problems = usageProblems(lang, code, spec);
  if (spec.runOnly) {
    if (problems.length) return { pass: false, message: problems[0], tips: usageTips(lang, code, spec), user, expected };
    return { pass: true, message: spec.chartCheck ? "Your chart passes every check." : "Ran successfully.", user, expected };
  }
  if (!expected.ok) return { pass: false, message: "The reference solution failed to run (" + expected.error + "). This is a bug in the lesson.", user, expected };
  if (spec.output === "text") {
    const a = (user.text ?? "").trim().replace(/\s+/g, " ");
    const b = (expected.text ?? "").trim().replace(/\s+/g, " ");
    if (a !== b) {
      const ua = (user.text ?? "").trim().split("\n");
      const eb = (expected.text ?? "").trim().split("\n");
      const i = eb.findIndex((line, k) => line.trim().replace(/\s+/g, " ") !== (ua[k] ?? "").trim().replace(/\s+/g, " "));
      const at = i < 0 ? ua.length : i;
      return {
        pass: false,
        message: "The printed output isn't what was expected.",
        details: [`Line ${at + 1} should be \`${eb[at] ?? "(nothing)"}\` but yours is \`${ua[at] ?? "(nothing)"}\`.`],
        tips: ["Print exactly what the prompt asks for: the same text, spacing and number of decimals. Extra print() lines count too."],
        user,
        expected,
      };
    }
  } else {
    if (!user.table) {
      const v = spec.resultVar ?? "result";
      return {
        pass: false,
        message: lang === "python" || lang === "r" ? `Store your answer in a variable called ${v}.` : "Your code didn't produce a table.",
        tips:
          lang === "python"
            ? [`End with ${v} = ... holding a DataFrame (or a Series/number). A value that's only printed isn't checked.`]
            : lang === "r"
              ? [`End with ${v} <- ... holding a data frame (or a vector/number). A value that's only printed isn't checked.`]
              : lang === "sql"
                ? ["The last statement has to be a SELECT: CREATE and other statements don't return rows."]
                : ["Return a table: a query (EVALUATE ...) or a let ... in expression whose last step is a table."],
        user,
        expected,
      };
    }
    const ordered = spec.ordered ?? /ORDER\s+BY|Table\.Sort|sort_values|order\(|arrange\(/i.test(referenceCode);
    const c = compareTables(user.table, expected.table!, { ordered, ignoreColumnNames: spec.ignoreColumnNames, lang: lang as Lang });
    if (!c.pass) return { pass: false, message: c.message, details: c.details, tips: c.tips, user, expected };
  }
  if (problems.length) return { pass: false, message: `Right result! ${problems[0]}`, tips: usageTips(lang, code, spec), user, expected };
  return { pass: true, message: "Correct!", user, expected };
}
