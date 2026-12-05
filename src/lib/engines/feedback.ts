/**
 * Turning "wrong" into something you can act on.
 *
 * - diagnoseTables: compares your result table with the target and says exactly
 *   what differs (which column, which row, expected vs yours) and what usually
 *   causes that kind of difference in each language.
 * - explainError: adds a plain-language cause and fix to an engine error, with
 *   "did you mean" suggestions for misspelt columns, tables and functions.
 *
 * Pure functions (no browser APIs), so they're covered by unit tests.
 */
import type { Cell, Lang, ResultTable } from "./types";
import { TABLES } from "@/lib/data/model";
import { docsFor, lookupFn } from "@/lib/function-docs";

export interface Diagnosis {
  pass: boolean;
  message: string;
  /** Facts about the difference: "For Category = Bikes, Revenue should be 37,700 but yours is 47,750". */
  details: string[];
  /** What usually causes it and what to try. */
  tips: string[];
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

/** The closest candidates to a misspelt name (case-insensitive, small edit distance or containment). */
export function closest(name: string, candidates: string[], max = 3): string[] {
  const n = name.toLowerCase().replace(/[\s_]/g, "");
  if (!n) return [];
  const scored = [...new Set(candidates)]
    .map((c) => {
      const k = c.toLowerCase().replace(/[\s_]/g, "");
      let score = levenshtein(n, k);
      if (k === n) score = 0;
      else if (k.includes(n) || n.includes(k)) score = Math.min(score, 1.5);
      return { c, score };
    })
    .filter((x) => x.score <= Math.max(2, Math.floor(n.length / 3)))
    .sort((a, b) => a.score - b.score || a.c.length - b.c.length);
  return scored.slice(0, max).map((x) => x.c);
}

const MODEL_COLUMNS: { table: string; column: string }[] = TABLES.flatMap((t) => t.columns.map((c) => ({ table: t.name, column: c.name })));

/** "Sales[OrderDate]" style suggestions for a column name that doesn't exist. */
function columnSuggestions(lang: Lang, name: string): string[] {
  const bare = name.replace(/^.*[.[]/, "").replace(/[\]'"`]/g, "").trim();
  const hits = closest(bare, MODEL_COLUMNS.map((c) => c.column));
  return hits.flatMap((col) =>
    MODEL_COLUMNS.filter((c) => c.column === col)
      .slice(0, 2)
      .map((c) => (lang === "dax" ? `${c.table}[${c.column}]` : lang === "m" ? `[${c.column}]` : lang === "sql" ? `${c.table}.${c.column}` : `'${c.column}'`)),
  );
}

function fmt(v: Cell): string {
  if (v === null || v === "") return "(blank)";
  if (typeof v === "string" && v !== v.trim()) return `"${v}"`;
  if (typeof v === "number") {
    const r = Math.round(v * 100) / 100;
    return Math.abs(r) >= 1000 ? r.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(r);
  }
  return String(v);
}

const isBlank = (v: Cell) => v === null || v === "" || v === "NaN" || v === "NA";
const asNum = (v: Cell): number | null => {
  if (typeof v === "number") return isFinite(v) ? v : null;
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  return null;
};
const normName = (s: string) => s.replace(/^.*\[(.+)\]$/, "$1").replace(/[\s_.]/g, "").toLowerCase();

function normCell(v: Cell): string {
  if (isBlank(v)) return "∅";
  if (typeof v === "boolean") return v ? "b:1" : "b:0";
  const n = asNum(v);
  if (n !== null) return "n:" + (Math.round(n * 1e4) / 1e4).toString();
  let s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}([T ]00:00:00(\.000)?Z?)?$/.test(s)) s = s.slice(0, 10);
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === "true" ? "b:1" : "b:0";
  return "s:" + s;
}

function decimalsIn(values: Cell[]): number {
  let d = 0;
  for (const v of values) {
    const n = asNum(v);
    if (n === null) continue;
    const s = String(Math.round(n * 1e6) / 1e6);
    const i = s.indexOf(".");
    if (i >= 0) d = Math.max(d, s.length - i - 1);
  }
  return d;
}

// ---------------------------------------------------------------------------
// Language-specific advice
// ---------------------------------------------------------------------------

const RENAME: Record<Lang, string> = {
  sql: "name it with AS, e.g. SUM(Quantity) AS Units",
  dax: 'name it in the query, e.g. SUMMARIZECOLUMNS(Product[Category], "Units", [Total Units]), or name the measure exactly as asked',
  m: 'name it in the step that creates it, e.g. Table.AddColumn(Source, "Units", each ...), or use Table.RenameColumns',
  python: 'name it when you create it, e.g. df["Units"] = ..., .agg(Units=("Quantity", "sum")) or .rename(columns={...})',
  r: "name it when you create it, e.g. data.frame(Units = ...), or set names(result)",
};

const TOO_MANY: Record<Lang, string[]> = {
  sql: [
    "A WHERE condition is missing or too loose (check AND/OR brackets and date ranges).",
    "GROUP BY lists more columns than the result needs, so groups are split further.",
    "A JOIN matches several rows per key and multiplies rows: check the ON columns.",
  ],
  dax: [
    "A filter is missing: add it in CALCULATE, FILTER or the query.",
    "The query groups by an extra column (SUMMARIZECOLUMNS / ADDCOLUMNS / VALUES).",
    "A measure returns 0 instead of BLANK, which keeps empty rows visible.",
  ],
  m: [
    "Table.SelectRows is missing a condition, or the condition is too loose.",
    "Table.Group groups by more columns than the result needs.",
    "A merge (Table.NestedJoin + expand) matches several rows per key.",
  ],
  python: [
    "A filter is missing: df[df['Col'] == value] or .query(...).",
    "groupby uses more columns than the result needs.",
    "A merge matches several rows per key and duplicates rows.",
  ],
  r: [
    "A filter is missing: df[df$Col == value, ] or subset(...).",
    "aggregate / tapply groups by more columns than the result needs.",
    "merge matches several rows per key and duplicates rows.",
  ],
};

const TOO_FEW: Record<Lang, string[]> = {
  sql: [
    "A WHERE condition is too strict: AND where OR was meant, = instead of IN, or a date range that cuts off the ends (BETWEEN includes both ends).",
    "An INNER JOIN drops rows with no match; LEFT JOIN keeps them.",
    "NULLs: = NULL never matches, use IS NULL. A condition on the right-hand table of a LEFT JOIN belongs in ON, not WHERE.",
    "HAVING removes whole groups, so check its condition.",
  ],
  dax: [
    "An extra filter in CALCULATE or FILTER removes rows.",
    "Rows whose measure is BLANK are hidden, so check the measure returns a value for every row you expect.",
    "The filter doesn't reach this table: check relationship direction (CROSSFILTER, TREATAS).",
  ],
  m: [
    "Table.SelectRows is too strict. Text comparisons are case-sensitive in M.",
    "A merge with JoinKind.Inner drops rows with no match; JoinKind.LeftOuter keeps them.",
    "Table.Distinct or Table.Group combined rows that should stay separate.",
  ],
  python: [
    "A filter is too strict: & vs |, == on text with different capitals or spaces.",
    "merge defaults to how='inner', so use how='left' to keep unmatched rows.",
    "dropna() or drop_duplicates() removed rows you need.",
  ],
  r: [
    "A filter is too strict: & vs |, == on text with different capitals.",
    "merge drops unmatched rows unless all.x = TRUE.",
    "NA in a condition drops the row; use !is.na(x) & ... deliberately.",
  ],
};

const CLEAN: Record<Lang, string> = {
  sql: "TRIM(x), UPPER(x) or LOWER(x)",
  dax: "TRIM(x), UPPER(x) or LOWER(x)",
  m: "Table.TransformColumns with Text.Trim, then Text.Upper / Text.Proper",
  python: "df['Col'].str.strip().str.upper() (or .str.title())",
  r: "toupper(trimws(x))",
};

const SORT_HOW: Record<Lang, string> = {
  sql: "ORDER BY column DESC (largest first) or ASC",
  dax: "ORDER BY in the query (EVALUATE … ORDER BY [Col] DESC)",
  m: 'Table.Sort(Source, {{"Col", Order.Descending}})',
  python: "df.sort_values('Col', ascending=False)",
  r: "df[order(df$Col, decreasing = TRUE), ]",
};

function valueTips(lang: Lang, direction: "higher" | "lower" | "other"): string[] {
  if (direction === "higher") {
    return [
      "Yours is too high, so you're probably counting rows you shouldn't. Look for a filter that's missing, or a join that duplicates rows.",
      lang === "dax"
        ? "Check the filter context: ALL / REMOVEFILTERS removes filters the result needs, and a total ignores a row filter."
        : "Check the formula: is a discount, cost or other deduction missing, or is something added twice?",
    ];
  }
  if (direction === "lower") {
    return [
      "Yours is too low, so you're probably missing rows. Look for a filter that's too strict, or an inner join that drops unmatched rows.",
      lang === "dax"
        ? "Check the filter context: a slicer or row filter may be applied where the target removes it (ALL, REMOVEFILTERS)."
        : "Check the formula: is something subtracted that shouldn't be, or did you use COUNT where the target sums (or the reverse)?",
    ];
  }
  return ["Compare your formula with the prompt word by word: the right column, the right aggregation (SUM, AVERAGE, COUNT, DISTINCTCOUNT) and the right filter."];
}

// ---------------------------------------------------------------------------
// Comparing tables
// ---------------------------------------------------------------------------

export function diagnoseTables(
  user: ResultTable,
  expected: ResultTable,
  opts: { ordered?: boolean; ignoreColumnNames?: boolean; lang?: Lang } = {},
): Diagnosis {
  const lang = opts.lang ?? "sql";
  const details: string[] = [];
  const tips: string[] = [];

  // 1. Columns
  if (!opts.ignoreColumnNames) {
    const u = user.columns.map(normName);
    const e = expected.columns.map(normName);
    const missing = expected.columns.filter((_, i) => !u.includes(e[i]));
    const extra = user.columns.filter((_, i) => !e.includes(u[i]));
    if (missing.length || extra.length) {
      for (const m of missing) {
        const guess = closest(m, extra, 1)[0];
        details.push(guess ? `The target has a column **${m}**; yours looks like it's called **${guess}**.` : `Missing column: **${m}**.`);
      }
      const explained = new Set(missing.map((m) => closest(m, extra, 1)[0]).filter(Boolean));
      const leftover = extra.filter((x) => !explained.has(x));
      if (leftover.length) details.push(`Not in the target: ${leftover.map((x) => `**${x}**`).join(", ")}. Leave ${leftover.length > 1 ? "them" : "it"} out of the result.`);
      details.push(`Target columns: ${expected.columns.join(", ")}. Yours: ${user.columns.join(", ") || "(none)"}.`);
      if (lang === "dax" && missing.some((m) => m.startsWith("[")))
        tips.push(`The visual shows one column per measure. Define ${missing.filter((m) => m.startsWith("[")).join(", ")} with exactly that name (Name = expression), each on its own line.`);
      else if (missing.length) tips.push(`Column names have to match the prompt (capitals and spaces don't matter): ${RENAME[lang]}.`);
      return { pass: false, message: "The columns don't match yet.", details, tips };
    }
  } else if (user.columns.length !== expected.columns.length) {
    return { pass: false, message: `Expected ${expected.columns.length} column(s), got ${user.columns.length}.`, details, tips: ["Return only the columns the prompt asks for, in that order."] };
  }

  const order = opts.ignoreColumnNames ? expected.columns.map((_, i) => i) : expected.columns.map((c) => user.columns.map(normName).indexOf(normName(c)));
  const uRows = user.rows.map((r) => order.map((i) => r[i] ?? null));
  const eRows = expected.rows;
  const rowKey = (r: Cell[]) => r.map(normCell).join("\u0001");

  // Key columns: the text/date column(s) that identify a row (Category, Customer, Month…).
  // Prefer the one whose values you already have right, so the other columns can be compared.
  const textCols = expected.columns
    .map((_, i) => i)
    .filter((i) => eRows.length > 0 && eRows.every((r) => isBlank(r[i]) || asNum(r[i]) === null) && eRows.some((r) => !isBlank(r[i])));
  const uniqueIn = (rows: Cell[][], cols: number[]) => new Set(rows.map((r) => cols.map((i) => normCell(r[i])).join("\u0001"))).size === rows.length;
  const overlap = (cols: number[]) => {
    const have = new Set(uRows.map((r) => cols.map((i) => normCell(r[i])).join("\u0001")));
    return eRows.filter((r) => have.has(cols.map((i) => normCell(r[i])).join("\u0001"))).length;
  };
  let keyIdx: number[] = [];
  const singles = textCols.filter((i) => uniqueIn(eRows, [i])).sort((a, b) => overlap([b]) - overlap([a]) || a - b);
  if (singles.length) keyIdx = [singles[0]];
  else {
    for (let a = 0; a < textCols.length && !keyIdx.length; a++)
      for (let b = a + 1; b < textCols.length; b++)
        if (uniqueIn(eRows, [textCols[a], textCols[b]])) {
          keyIdx = [textCols[a], textCols[b]];
          break;
        }
  }
  const keyOf = (r: Cell[]) => keyIdx.map((i) => normCell(r[i])).join("\u0001");
  const keyLabel = (r: Cell[]) => keyIdx.map((i) => `${expected.columns[i]} = ${fmt(r[i])}`).join(", ");
  const keysUnique = keyIdx.length > 0;

  // 2. Row count
  if (uRows.length !== eRows.length) {
    const more = uRows.length > eRows.length;
    const message =
      uRows.length === 0
        ? `Your result is empty, but the target has ${eRows.length} row${eRows.length === 1 ? "" : "s"}.`
        : `The target has ${eRows.length} row${eRows.length === 1 ? "" : "s"}; yours has ${uRows.length}.`;
    if (keysUnique) {
      const eKeys = new Map(eRows.map((r) => [keyOf(r), r]));
      const uCount = new Map<string, number>();
      for (const r of uRows) uCount.set(keyOf(r), (uCount.get(keyOf(r)) ?? 0) + 1);
      const missingRows = eRows.filter((r) => !uCount.has(keyOf(r)));
      const extraRows = uRows.filter((r) => !eKeys.has(keyOf(r)));
      const dupes = [...uCount.entries()].filter(([k, n]) => n > 1 && eKeys.has(k));
      if (missingRows.length) details.push(`Missing from yours: ${missingRows.slice(0, 5).map(keyLabel).join("; ")}${missingRows.length > 5 ? ` and ${missingRows.length - 5} more` : ""}.`);
      if (extraRows.length) details.push(`In yours but not the target: ${[...new Set(extraRows.map(keyLabel))].slice(0, 5).join("; ")}${extraRows.length > 5 ? " …" : ""}.`);
      if (dupes.length) {
        const [k, n] = dupes[0];
        details.push(`Some rows appear more than once, e.g. ${keyLabel(eKeys.get(k)!)} appears ${n} times. The result should have one row per ${keyIdx.map((i) => expected.columns[i]).join(" + ")}.`);
        tips.push(lang === "sql" ? "Duplicates usually come from a JOIN that matches several rows, or from a GROUP BY that's missing. Group by the key columns, or use EXISTS instead of a JOIN when you only need to check a match." : "Duplicates usually come from a join/merge that matches several rows per key, or a missing group-by step.");
      }
    }
    tips.push(...(more ? TOO_MANY : TOO_FEW)[lang]);
    return { pass: false, message, details, tips };
  }

  // 3. Same rows, different order?
  const uSorted = uRows.map(rowKey).sort();
  const eSorted = eRows.map(rowKey).sort();
  const sameSet = uSorted.every((k, i) => k === eSorted[i]);
  if (sameSet) {
    if (opts.ordered && uRows.some((r, i) => rowKey(r) !== rowKey(eRows[i]))) {
      const sortCol = sortedBy(expected);
      if (sortCol) details.push(`The target is sorted by **${expected.columns[sortCol.index]}**, ${sortCol.desc ? (sortCol.numeric ? "largest first" : "Z to A") : sortCol.numeric ? "smallest first" : "A to Z"}.`);
      details.push(`The target's first row is ${fmtRow(expected, eRows[0])}; yours is ${fmtRow(expected, uRows[0])}.`);
      tips.push(`Sort the result: ${SORT_HOW[lang]}.`);
      return { pass: false, message: "Every value is right, but the rows are in a different order.", details, tips };
    }
  } else {
    // 4. Values differ: line rows up by key when we can, otherwise by position.
    const pairs: { e: Cell[]; u: Cell[] | undefined }[] = [];
    if (keysUnique) {
      const byKey = new Map(uRows.map((r) => [keyOf(r), r]));
      for (const r of eRows) pairs.push({ e: r, u: byKey.get(keyOf(r)) });
      const missingRows = pairs.filter((p) => !p.u).map((p) => p.e);
      if (missingRows.length) {
        const extra = uRows.filter((r) => !eRows.some((e) => keyOf(e) === keyOf(r)));
        details.push(`Missing from yours: ${missingRows.slice(0, 5).map(keyLabel).join("; ")}.`);
        if (extra.length) details.push(`In yours instead: ${extra.slice(0, 5).map(keyLabel).join("; ")}.`);
        const caseOnly = missingRows.some((m) => extra.some((x) => keyOf(x).toLowerCase() === keyOf(m).toLowerCase()));
        if (caseOnly) tips.push(`Only capitals or extra spaces differ, so the text needs cleaning: ${CLEAN[lang]}.`);
        tips.push(...TOO_FEW[lang].slice(0, 2));
        return { pass: false, message: "You have the right number of rows, but not the same ones.", details, tips };
      }
    } else {
      const sortedE = opts.ordered ? eRows : [...eRows].sort((a, b) => (rowKey(a) < rowKey(b) ? -1 : 1));
      const sortedU = opts.ordered ? uRows : [...uRows].sort((a, b) => (rowKey(a) < rowKey(b) ? -1 : 1));
      sortedE.forEach((r, i) => pairs.push({ e: r, u: sortedU[i] }));
    }

    // Find the columns that differ and describe the first difference in each.
    const diffCols: number[] = [];
    for (let c = 0; c < expected.columns.length; c++) {
      if (pairs.some((p) => p.u && normCell(p.u[c]) !== normCell(p.e[c]))) diffCols.push(c);
    }
    let direction: "higher" | "lower" | "other" = "other";
    for (const c of diffCols.slice(0, 2)) {
      const bad = pairs.filter((p) => p.u && normCell(p.u[c]) !== normCell(p.e[c]));
      const first = bad[0];
      const where = keysUnique ? `For ${keyLabel(first.e)}, ` : pairs.length > 1 ? "In one row, " : "";
      const ev = first.e[c];
      const uv = first.u![c];
      const en = asNum(ev);
      const un = asNum(uv);
      let line = `${where}**${expected.columns[c]}** should be **${fmt(ev)}** but yours is **${fmt(uv)}**`;
      if (en !== null && un !== null && en !== 0) {
        const pct = ((un - en) / Math.abs(en)) * 100;
        line += ` (${Math.abs(pct) < 0.1 ? "a tiny difference" : `${Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}% ${pct > 0 ? "higher" : "lower"}`})`;
        if (direction === "other") direction = un > en ? "higher" : "lower";
      }
      line += ".";
      if (bad.length > 1) line += ` ${bad.length} of ${pairs.length} rows differ in this column.`;
      details.push(line);

      // Patterns across the whole column.
      const nums = bad.map((p) => [asNum(p.e[c]), asNum(p.u![c])] as const).filter(([a, b]) => a !== null && b !== null && a !== 0) as [number, number][];
      if (nums.length >= 1) {
        const ratios = nums.map(([a, b]) => b / a);
        const r0 = ratios[0];
        const allSameRatio = ratios.every((r) => Math.abs(r - r0) < 1e-6 * Math.max(1, Math.abs(r0)));
        const closeEnough = nums.every(([a, b]) => Math.abs(a - b) <= Math.max(0.01, Math.abs(a) * 0.002));
        if (closeEnough) {
          const d = decimalsIn(eRows.map((r) => r[c]));
          tips.push(`The numbers are very close: check rounding. The target ${d === 0 ? "uses whole numbers" : `has up to ${d} decimal place${d === 1 ? "" : "s"}`} (e.g. ROUND(value, ${d})), and round only at the end, not each row first.`);
        } else if (allSameRatio && nums.length > 1) {
          if (Math.abs(r0 - 100) < 1e-6 || Math.abs(r0 - 0.01) < 1e-9) tips.push("Every value is off by a factor of 100: a percentage versus a fraction. Check whether the target multiplies by 100.");
          else if (Math.abs(r0 + 1) < 1e-9) tips.push("Every value has the wrong sign: subtract the other way round (b − a instead of a − b).");
          else tips.push(`Every value is off by the same factor (×${Math.round(r0 * 1000) / 1000}). Look for one missing or extra multiplication in the formula (a discount, a price, a count).`);
        }
      }
      if (isBlank(uv) && !isBlank(ev)) tips.push(lang === "sql" ? "Yours is blank where the target has a value: NULLs spread through arithmetic, so use COALESCE(x, 0) or check the join keeps the row." : lang === "dax" ? "Yours is BLANK where the target has a value: the filter context there may remove all rows, or a relationship isn't filtering as you expect." : "Yours is blank/NA where the target has a value: check missing values and joins.");
      if (!isBlank(uv) && isBlank(ev)) tips.push("The target is blank there: that row should have no value (BLANK / NULL), not 0 or text.");
      if (en === null && un === null && typeof ev === "string" && typeof uv === "string" && ev.trim().toLowerCase() === uv.trim().toLowerCase())
        tips.push(`Only capitals or extra spaces differ, so the text needs cleaning: ${CLEAN[lang]}.`);
    }
    if (diffCols.length > 2) details.push(`Other columns that differ: ${diffCols.slice(2).map((c) => expected.columns[c]).join(", ")}.`);
    if (direction !== "other" || !tips.length) tips.push(...valueTips(lang, direction));
    return { pass: false, message: diffCols.length === 1 ? `Close: only **${expected.columns[diffCols[0]]}** is different.` : "Some values are different.", details, tips };
  }

  // 5. Total row (DAX matrices)
  if (expected.totalRow) {
    const ut = user.totalRow ? order.map((i) => user.totalRow![i] ?? null) : null;
    const diff = expected.totalRow.findIndex((v, i) => normCell(v) !== normCell(ut ? ut[i] : null));
    if (diff >= 0) {
      details.push(`Total **${expected.columns[diff]}** should be **${fmt(expected.totalRow[diff])}** but yours is **${fmt(ut ? ut[diff] : null)}**.`);
      tips.push(
        "The total is evaluated with no row filter, so a measure that only works per row (e.g. one using SELECTEDVALUE or VALUES) behaves differently there.",
        "If the total should be the sum of the rows, iterate: SUMX(VALUES(Product[Category]), [Measure]). If it should be a grand figure, check ALL / REMOVEFILTERS.",
      );
      return { pass: false, message: "Every row matches, but the Total row is different.", details, tips };
    }
  }
  return { pass: true, message: "Matches the expected result.", details, tips };
}

function fmtRow(t: ResultTable, r: Cell[]): string {
  return r
    .slice(0, 4)
    .map((v, i) => `${t.columns[i]} ${fmt(v)}`)
    .join(", ");
}

function sortedBy(t: ResultTable): { index: number; desc: boolean; numeric: boolean } | null {
  if (t.rows.length < 2) return null;
  // Prefer numeric columns (usually "largest first"), then the first column.
  const cols = t.columns.map((_, i) => i).sort((a, b) => Number(asNum(t.rows[0][b]) !== null) - Number(asNum(t.rows[0][a]) !== null));
  for (const i of cols) {
    const vals = t.rows.map((r) => r[i]);
    const numeric = vals.every((v) => asNum(v) !== null);
    const cmp = (a: Cell, b: Cell) => (numeric ? asNum(a)! - asNum(b)! : String(a ?? "").localeCompare(String(b ?? "")));
    const distinct = new Set(vals.map(String)).size > 1;
    if (!distinct) continue;
    if (vals.every((v, k) => k === 0 || cmp(vals[k - 1], v) >= 0)) return { index: i, desc: true, numeric };
    if (vals.every((v, k) => k === 0 || cmp(vals[k - 1], v) <= 0)) return { index: i, desc: false, numeric };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Explaining errors
// ---------------------------------------------------------------------------

/** Unbalanced brackets or an unclosed quote, ignoring strings and comments. */
export function bracketProblems(lang: Lang, code: string): string[] {
  const comment = lang === "sql" ? /--[^\n]*/g : lang === "python" || lang === "r" ? /#[^\n]*/g : /\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
  let s = code.replace(comment, "");
  const quotes = lang === "dax" || lang === "m" ? ['"'] : lang === "sql" ? ["'"] : ['"', "'"];
  for (const q of quotes) {
    const count = (s.match(new RegExp(q, "g")) ?? []).length - (lang === "m" || lang === "dax" ? (s.match(new RegExp(q + q, "g")) ?? []).length * 2 : 0);
    if (count % 2 === 1) return [`A text value is missing its closing quote (${q}).`];
    s = s.replace(new RegExp(`${q}[^${q}]*${q}`, "g"), q + q);
  }
  if (lang === "dax") s = s.replace(/'[^']*'/g, "''");
  const out: string[] = [];
  for (const [o, c, name] of [
    ["(", ")", "parentheses"],
    ["[", "]", "square brackets"],
    ["{", "}", "curly braces"],
  ] as const) {
    const a = s.split(o).length - 1;
    const b = s.split(c).length - 1;
    if (a !== b) out.push(`Your ${name} don't pair up: ${a} "${o}" and ${b} "${c}". ${a > b ? `Add ${a - b} "${c}"` : `Remove ${b - a} "${c}" (or add "${o}")`}.`);
  }
  return out;
}

function fnSuggestion(lang: Lang, name: string): string | null {
  const hit = closest(name, [...docsFor(lang).values()].map((d) => d.name), 2);
  if (!hit.length) return null;
  return `Did you mean ${hit.map((h) => `\`${h}\``).join(" or ")}?`;
}

function signatureTip(lang: Lang, name: string): string | null {
  const d = lookupFn(lang, name);
  return d ? `\`${d.signature}\`: ${d.description}` : null;
}

/** Blanks left in a scaffold: "Total = ", an empty M step, a query ending in WHERE. */
export function unfinishedParts(lang: Lang, code: string): string[] {
  const out: string[] = [];
  const lines = code.split("\n");
  if (lang === "dax") {
    for (const l of lines) {
      const m = l.match(/^\s*(?:MEASURE\s+)?([^=\n]*?\S)\s*:?=\s*$/);
      if (m && !/^(VAR|RETURN|DEFINE|EVALUATE)\b/i.test(m[1])) out.push(`**${m[1].trim()}** has nothing after "=" yet: write the calculation there, e.g. SUM(Sales[Quantity]).`);
    }
    if (/\bRETURN\s*$/i.test(code.trim())) out.push("RETURN is empty: return the variable (or expression) that holds the answer.");
  }
  if (lang === "m") {
    for (const l of lines) {
      const m = l.match(/^\s*(#"[^"]+"|[A-Za-z_][\w.]*)\s*=\s*,?\s*$/);
      if (m) out.push(`The step **${m[1]}** is empty: write the expression that produces it (it usually starts from the step above it).`);
    }
    if (/,\s*\n\s*in\b/.test(code)) out.push("Remove the comma after the last step: the step just before `in` has no comma.");
  }
  if (lang === "sql") {
    const t = code.replace(/--[^\n]*/g, "").trim().replace(/;$/, "").trim();
    const m = t.match(/\b(WHERE|AND|OR|ON|BY|SELECT|FROM|HAVING|JOIN|AS|THEN|ELSE|WHEN)$/i);
    if (m) out.push(`The query stops at **${m[1].toUpperCase()}**: finish that clause.`);
    if (/,\s*FROM\b/i.test(t)) out.push("Remove the comma just before FROM.");
  }
  if (lang === "python") for (const l of lines) if (/^\s*[\w.[\]'"]+\s*=\s*$/.test(l)) out.push(`\`${l.trim()}\` is unfinished: write what goes after "=".`);
  if (lang === "r") for (const l of lines) if (/^\s*[\w.$]+\s*<-\s*$/.test(l)) out.push(`\`${l.trim()}\` is unfinished: write what goes after "<-".`);
  return out;
}

/** Plain-language causes and fixes for an engine error. */
export function explainError(lang: Lang, error: string, code = ""): string[] {
  const tips: string[] = [];
  const e = error;
  const push = (t: string | null | undefined) => {
    if (t && !tips.includes(t)) tips.push(t);
  };
  for (const u of unfinishedParts(lang, code)) push(u);

  if (lang === "sql") {
    let m = e.match(/no column called (\S+?)\.?\s|no such column: (\S+)/);
    if (m) {
      const name = (m[1] ?? m[2]).replace(/\.$/, "");
      const s = columnSuggestions("sql", name);
      if (s.length) push(`Did you mean ${s.join(" or ")}?`);
      push("A name you create with AS in the SELECT list can't be used in WHERE or GROUP BY of the same query. Repeat the expression, or compute it in a CTE and filter in the outer query.");
      push("If the column comes from a joined table, prefix it with that table's alias (p.Category) and check the alias is defined in FROM/JOIN.");
    }
    m = e.match(/no table called (\S+?)\.?\s|no such table: (?:main\.)?(\S+)/);
    if (m) {
      const name = (m[1] ?? m[2]).replace(/\.$/, "");
      const t = closest(name, TABLES.map((x) => x.name), 2);
      if (t.length) push(`Did you mean ${t.join(" or ")}?`);
      push("A CTE name only exists inside its own WITH … SELECT statement, and a temp table only after the statement that creates it has run (end each statement with ;).");
      if (/main\./.test(e)) push("A view can't read a TEMP table: build the view on a real table or another view.");
    }
    if (/misuse of window function/.test(e)) push("Window functions (RANK, ROW_NUMBER, SUM … OVER) can't go in WHERE or GROUP BY. Compute them in a CTE, then filter in the outer query: WHERE rnk = 1.");
    if (/misuse of aggregate/.test(e)) push("Filter groups with HAVING SUM(...) > x after GROUP BY. WHERE runs before grouping, so it can't see totals.");
    m = e.match(/no such function: (\w+)/);
    if (m) {
      push(fnSuggestion("sql", m[1]));
      push("This SQLite engine supports the common T-SQL helpers (YEAR, MONTH, LEFT, DATEADD, DATEDIFF, TOP, ISNULL, CONCAT); others have SQLite names (SUBSTR for SUBSTRING, LENGTH for LEN).");
    }
    m = e.match(/wrong number of arguments to function (\w+)/);
    if (m) push(signatureTip("sql", m[1]) ?? "Check how many arguments this function takes.");
    if (/do not have the same number of result columns/.test(e)) push("Every SELECT in a UNION must return the same number of columns, in the same order.");
    if (/sub-select returns \d+ columns/.test(e)) push("A subquery used as a single value (or with IN) must return exactly one column.");
    m = e.match(/near "([^"]+)": syntax error|Syntax error near "([^"]+)"/);
    if (m) m = [m[0], m[1] ?? m[2]] as unknown as RegExpMatchArray;
    if (m) {
      const tok = m[1].toUpperCase();
      if (tok === "FROM") push("There's probably a comma after the last column in SELECT. Remove it.");
      else if (["WHERE", "GROUP", "ORDER", "HAVING", "JOIN", "ON"].includes(tok)) push(`Check the clause order: SELECT → FROM → JOIN … ON → WHERE → GROUP BY → HAVING → ORDER BY. "${m[1]}" may be in the wrong place, or the line before it is unfinished.`);
      else if (tok === ")") push("Something is missing before the closing bracket: an argument, or there's a trailing comma.");
      else if (tok === ",") push("There's a stray comma, or a missing column/expression between two commas.");
      else if (tok === "SELECT" || tok === "WITH") push("Two statements run together? End each statement with ; and separate CTEs with commas: WITH a AS (...), b AS (...) SELECT ...");
      else push(`Look just before "${m[1]}": a missing comma between columns, a missing operator, or a misspelt keyword.`);
    }
    if (/incomplete input/.test(e)) push("The query ends too early: a bracket or quote isn't closed, or a clause is unfinished.");
    if (/unrecognized token/.test(e)) push("A text value is missing its closing quote. SQL text uses single quotes: 'Bikes'.");
    if (/ambiguous column/.test(e)) push("Two joined tables have this column. Prefix it with an alias, e.g. s.ProductKey.");
  }

  if (lang === "dax") {
    let m = e.match(/has no column \[([^\]]+)\]|Can't find a (?:measure or )?column named \[([^\]]+)\]/);
    if (m) {
      const s = columnSuggestions("dax", m[1] ?? m[2]);
      if (s.length) push(`Did you mean ${s.join(" or ")}?`);
      push("Columns are written Table[Column]; measures are written [Measure] and must be defined (in DEFINE MEASURE or the exercise) before you use them.");
    }
    m = e.match(/"([^"]+)" isn't a variable, table or function/);
    if (m) {
      push(fnSuggestion("dax", m[1]));
      push("A VAR only exists inside the expression that defines it, up to its RETURN.");
    }
    m = e.match(/Can't find a table named '([^']+)'/);
    if (m) {
      const t = closest(m[1], TABLES.map((x) => x.name), 2);
      if (t.length) push(`Did you mean ${t.join(" or ")}?`);
    }
    m = e.match(/^(\w+(?:\.\w+)?) expects/);
    if (m) push(signatureTip("dax", m[1]));
    if (/table of multiple values/.test(e)) push("A column was used where one value is needed. Use an aggregation (SUM, MAX), SELECTEDVALUE(column) for the single selected value, or an iterator (SUMX) to work row by row.");
    if (/single value, but a table is needed/.test(e)) push("This argument needs a table: FILTER(Table, condition), VALUES(column), ALL(Table) or the table name itself.");
    if (/needs a row context/.test(e)) push("RELATED and column references like Sales[Quantity] on their own need a row: use them inside SUMX/FILTER/ADDCOLUMNS or a calculated column.");
    if (/ended too early/.test(e)) push("The formula stops before it's complete: finish the expression after = , and close every bracket you opened.");
    if (/Expected|Unexpected|unexpected/.test(e)) {
      push('Common DAX syntax slips: a missing comma between arguments, "=" instead of ":=" is fine in measures, table names with spaces need quotes (\'Date\'), and text uses double quotes ("Bikes").');
    }
  }

  if (lang === "m") {
    let m = e.match(/column '([^']+)' of the table wasn't found/);
    if (m) {
      const cols = e.match(/Columns: (.+)\.$/)?.[1].split(", ") ?? [];
      const s = closest(m[1], cols, 2);
      if (s.length) push(`Did you mean ${s.map((x) => `[${x}]`).join(" or ")}? M names are case-sensitive.`);
      push("Check which step you're reading from: a column only exists after the step that creates or renames it, and Table.Group / Table.SelectColumns keep only the columns you list.");
    }
    m = e.match(/The name '([^']+)' wasn't recognized|name '([^']+)' (?:isn't|is not) (?:defined|recognized)/i);
    if (m) {
      const n = m[1] ?? m[2];
      if (n.includes(".")) push(fnSuggestion("m", n));
      push("M is case-sensitive (Table.SelectRows, not table.selectrows). A step name with spaces needs #\"Step name\".");
    }
    if (/Unexpected keyword "in"/.test(e)) push("The step before `in` is unfinished, or it ends with a comma. The last step has no comma after it.");
    if (/Unexpected ","/.test(e)) push("Something is missing before that comma: an empty step (Name = ,) or an empty argument.");
    if (/Expected "," but found|Expected "in"/.test(e)) push("In a let expression every step ends with a comma except the last one, and the name after `in` is the step you want to return.");
    if (/Expected "\)"|Expected "}"|Expected "\]"/.test(e)) push("A bracket isn't closed, or two arguments are missing a comma between them.");
    if (/convert|Cannot apply|cannot be converted/i.test(e)) push("Mixing types: text and numbers don't combine. Use Number.From / Text.From, or set types first with Table.TransformColumnTypes. Join text with &, not +.");
    if (/each/.test(code) && /_/.test(code) && /field '/.test(e)) push("Inside `each`, `_` is the current row (a record): refer to columns as [Column] or _[Column].");
  }

  if (lang === "python") {
    let m = e.match(/KeyError: ['"]?([^'"\n]+)['"]?/);
    if (m) {
      const s = columnSuggestions("python", m[1]);
      if (s.length) push(`Did you mean ${s.join(" or ")}? Column names are case-sensitive.`);
      push("A KeyError means the column (or key) doesn't exist at that point. Print df.columns to see what's there; a column created later or renamed earlier won't be found.");
    }
    m = e.match(/NameError: name '([^']+)' is not defined/);
    if (m) {
      const n = m[1];
      if (["pd", "np", "plt"].includes(n)) push(`Import it first: ${n === "pd" ? "import pandas as pd" : n === "np" ? "import numpy as np" : "import matplotlib.pyplot as plt"}.`);
      else push(`'${n}' hasn't been created yet: assign it before you use it (check the spelling and capitals). Variables from other exercises don't carry over.`);
    }
    m = e.match(/'(\w+)' object has no attribute '(\w+)'/);
    if (m) {
      const s = fnSuggestion("python", m[2]);
      if (s) push(s);
      push(`A ${m[1]} doesn't have .${m[2]}. If it's a column with spaces or an unusual name, use df["${m[2]}"] instead of df.${m[2]}.`);
    }
    if (/IndentationError|unexpected indent|expected an indented block/.test(e)) push("Python uses indentation for blocks: indent the lines under if/for/def by 4 spaces, and keep other lines at the left edge.");
    if (/SyntaxError/.test(e)) push("Check for a missing colon after if/for/def, a missing comma between arguments, unbalanced brackets, or = where == was meant.");
    if (/unsupported operand|can't multiply sequence|must be str, not|not supported between instances/.test(e)) push("Mixing text and numbers: convert with pd.to_numeric(df['Col']) or pd.to_datetime(df['Date']) first.");
    if (/You are trying to merge on/.test(e)) push("The merge keys have different types (e.g. text vs number). Convert one side with .astype(...) before merging.");
    if (/Length of values/.test(e)) push("The new column has a different length from the DataFrame. Build it from the same DataFrame (df['x'] = df['a'] * df['b']) rather than from another table.");
    if (/ZeroDivisionError|divide by zero/.test(e)) push("Something is divided by zero. Filter those rows out or guard the division.");
    if (/truth value of a Series is ambiguous/.test(e)) push("Use & and | (with brackets around each condition) instead of and / or when filtering a DataFrame: df[(df.a > 1) & (df.b == 'x')].");
  }

  if (lang === "r") {
    let m = e.match(/object '([^']+)' not found/);
    if (m) {
      const s = columnSuggestions("r", m[1]);
      if (s.length) push(`If it's a column, did you mean ${s.map((x) => x.replace(/'/g, "")).join(" or ")}? Refer to columns as df$Col, or pass data = df.`);
      push("R is case-sensitive, and a variable must be created (<-) before it's used.");
    }
    m = e.match(/could not find function "([^"]+)"/);
    if (m) {
      push(fnSuggestion("r", m[1]));
      if (/ggplot|geom_|aes|labs|theme/.test(m[1])) push("Load ggplot2 first: library(ggplot2).");
    }
    if (/unexpected symbol|unexpected string constant|unexpected numeric constant/.test(e)) push("Two things are next to each other without a comma or operator between them, e.g. a missing comma between arguments.");
    if (/unexpected '\)'|unexpected '\}'|unexpected end of input|unexpected ','/.test(e)) push("Brackets don't pair up, or there's an extra comma.");
    if (/undefined columns selected/.test(e)) push("A column name in df[ , cols] doesn't exist, or the comma is missing: rows go before the comma, columns after (df[df$x > 0, ]).");
    if (/non-numeric argument/.test(e)) push("Doing maths on text: convert with as.numeric(x) first.");
    if (/differing number of rows/.test(e)) push("The columns given to data.frame() have different lengths.");
    if (/\$ operator is invalid for atomic vectors/.test(e)) push("$ only works on data frames and lists; this value is a plain vector.");
  }

  for (const b of bracketProblems(lang, code)) push(b);
  return tips;
}
