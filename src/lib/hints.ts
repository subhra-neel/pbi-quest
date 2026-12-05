/**
 * Hints after the lesson's own: every hands-on exercise gets a ladder that
 * goes from a nudge to nearly the answer before "Show solution".
 *
 * 1. The lesson's hints (written for that exercise).
 * 2. Building blocks: the functions and keywords the solution uses that your
 *    starter doesn't, with their syntax and what they do.
 * 3. The first line of the solution that differs from the starter.
 */
import type { Lang } from "@/lib/engines/types";
import { lookupFn } from "@/lib/function-docs";

/** Clauses and keywords that aren't function calls, with what they do. */
const KEYWORDS: Record<Lang, [RegExp, string, string][]> = {
  sql: [
    [/\bWITH\b/i, "WITH name AS (…)", "a named step (CTE) the next step or the final SELECT can read from"],
    [/\bLEFT\s+JOIN\b/i, "LEFT JOIN t ON …", "keeps every row on the left, with NULLs where nothing matches"],
    [/(?<!LEFT\s)\bJOIN\b/i, "JOIN t ON a.key = b.key", "adds columns from another table where the keys match"],
    [/\bNOT\s+EXISTS\b/i, "NOT EXISTS (SELECT 1 FROM … WHERE … = outer.key)", "keeps rows with no matching row in the subquery"],
    [/(?<!NOT\s)\bEXISTS\b/i, "EXISTS (SELECT 1 FROM … WHERE … = outer.key)", "keeps rows that have at least one match, without duplicating them"],
    [/\bWHERE\b/i, "WHERE condition", "keeps only the rows that meet the condition, before grouping"],
    [/\bGROUP\s+BY\b/i, "GROUP BY col", "one result row per value; every other selected column must be aggregated"],
    [/\bHAVING\b/i, "HAVING SUM(x) > n", "filters groups after GROUP BY (WHERE can't see totals)"],
    [/\bORDER\s+BY\b/i, "ORDER BY col DESC", "sorts the result; DESC for largest first"],
    [/\bCASE\s+WHEN\b/i, "CASE WHEN cond THEN a ELSE b END", "an IF inside a query; inside SUM it makes a conditional total"],
    [/\bPARTITION\s+BY\b/i, "OVER (PARTITION BY g ORDER BY x)", "a window: the calculation restarts for each group g"],
    [/\bOVER\s*\(/i, "fn() OVER (ORDER BY x)", "a window function: calculates across rows without collapsing them"],
    [/\bBETWEEN\b/i, "x BETWEEN a AND b", "a range test that includes both ends"],
    [/\bNOT\s+IN\b/i, "x NOT IN (…)", "excludes the listed values (beware NULLs in a subquery)"],
    [/\bIN\s*\(/i, "x IN ('a', 'b')", "membership in a list, instead of several ORs"],
    [/\bLIKE\b/i, "x LIKE '%Bike'", "text pattern: % any text, _ one character"],
    [/\bIS\s+(NOT\s+)?NULL\b/i, "x IS NULL / IS NOT NULL", "the only way to test for a missing value"],
    [/\bDISTINCT\b/i, "SELECT DISTINCT / COUNT(DISTINCT x)", "removes duplicates"],
    [/\bUNION\b/i, "SELECT … UNION ALL SELECT …", "stacks results with the same columns"],
    [/\bCREATE\s+TEMP\s+TABLE\b/i, "CREATE TEMP TABLE t AS SELECT …;", "stores a result for later statements in the same run"],
    [/\bCREATE\s+VIEW\b/i, "CREATE VIEW v AS SELECT …;", "saves a query under a name you can SELECT from"],
  ],
  dax: [
    [/\bVAR\b/i, "VAR name = expression … RETURN result", "stores an intermediate value, evaluated once where it's defined"],
    [/\bDEFINE\b/i, "DEFINE MEASURE Table[Name] = …", "a query-scoped measure for testing in the DAX query view"],
    [/\bEVALUATE\b/i, "EVALUATE table_expression", "runs a DAX query that returns a table"],
    [/\bORDER\s+BY\b/i, "EVALUATE … ORDER BY [Col] DESC", "sorts the query result"],
  ],
  m: [
    [/\beach\b/, "each [Column] …", "a short function applied to every row; _ is the current row"],
    [/\btry\b/, "try expression otherwise fallback", "uses the fallback when the expression errors"],
    [/\bif\b/, "if cond then a else b", "conditional value (lower-case keywords)"],
  ],
  python: [
    [/\.groupby\(/, "df.groupby('col')", "splits rows into groups for .sum(), .agg(…) or .size()"],
    [/\.merge\(/, "df.merge(other, on='key', how='left')", "joins two DataFrames"],
    [/\.loc\[/, "df.loc[rows, cols]", "selects rows (often a condition) and columns by name"],
    [/lambda\b/, "lambda x: …", "a one-line function, e.g. for .apply"],
  ],
  r: [
    [/function\s*\(/, "function(x) …", "an anonymous function, e.g. for FUN ="],
    [/\$/, "df$Column", "one column of a data frame"],
    [/%in%/, "x %in% c('a', 'b')", "membership in a list"],
  ],
};

const callRe = /([A-Za-z_][A-Za-z0-9_.]*)\s*\(/g;

function callsIn(code: string): string[] {
  const out: string[] = [];
  for (const m of code.matchAll(callRe)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** Functions and keywords the solution uses that the starter doesn't, as hint lines. */
export function buildingBlocks(lang: Lang, starter: string, solution: string): string[] {
  const lines: string[] = [];
  const have = new Set(callsIn(starter).map((n) => n.toLowerCase()));
  for (const name of callsIn(solution)) {
    if (have.has(name.toLowerCase())) continue;
    const d = lookupFn(lang, name);
    if (!d) continue;
    const line = `\`${d.signature}\`: ${d.description}`;
    if (!lines.includes(line)) lines.push(line);
  }
  for (const [re, syntax, what] of KEYWORDS[lang]) {
    if (re.test(solution) && !re.test(starter)) lines.push(`\`${syntax}\`: ${what}.`);
  }
  return lines.slice(0, 5);
}

/** The first meaningful line of the solution that the starter doesn't have. */
export function firstNewLine(starter: string, solution: string): string | null {
  const clean = (l: string) => l.trim().replace(/\s+/g, " ");
  const have = new Set(starter.split("\n").map(clean));
  for (const raw of solution.split("\n")) {
    const l = clean(raw);
    if (!l || have.has(l) || /^(--|\/\/|#)/.test(l) || /^[)\]},;]+$/.test(l) || /^(in|let|RETURN|EVALUATE)$/i.test(l)) continue;
    return raw.trim();
  }
  return null;
}

/** How many lines the solution adds to the starter. */
function newLines(starter: string, solution: string): number {
  const clean = (l: string) => l.trim().replace(/\s+/g, " ");
  const have = new Set(starter.split("\n").map(clean));
  return solution.split("\n").map(clean).filter((l) => l && !have.has(l) && !/^[)\]},;]+$/.test(l)).length;
}

/** The full hint ladder for a hands-on exercise. */
export function hintLadder(lang: Lang, ex: { hints: string[]; starter: string; solution: string; check?: { runOnly?: boolean } }): string[] {
  const out = [...ex.hints];
  const blocks = buildingBlocks(lang, ex.starter, ex.solution);
  if (blocks.length) out.push(`You'll need:\n\n${blocks.map((b) => `- ${b}`).join("\n")}`);
  // Only when it's a start, not the whole answer (that's what "Show solution" is for).
  const first = firstNewLine(ex.starter, ex.solution);
  if (first && newLines(ex.starter, ex.solution) >= 3 && !ex.hints.some((h) => h.includes(first))) out.push(`Nearly there. The solution's first new line is:\n\n\`${first}\``);
  out.push(
    ex.check?.runOnly
      ? "Check the result against the prompt point by point: chart type, what's on each axis, colours, labels and title. Change one thing at a time and run again."
      : "Compare with the target: open “Show target result” and match its columns, row count and order. Run often and check each step before adding the next.",
  );
  return out;
}

/** A hint that is a piece of code (shown in code font) rather than a sentence. */
export function looksLikeCode(h: string): boolean {
  if (h.includes("`") || h.includes("\n")) return false;
  const t = h.trim();
  if (/^(The|This|A|An|Use|Add|Put|Replace|Change|Move|Remember|Check|Try|Start|Keep|Join|Group|Filter|Sort|Wrap|Inside|Then|First|Each|Only|Note|If|When|It|You|Your|Don't|Every|Point|Name|Write|Compute|Make|Rank|Return|Take|Count|Turn|Divide|Multiply|Subtract|Set|Pass|Call|Pick|Look|Compare|End)\s+[a-z]/.test(t)) return false;
  if (/[.!?]\s+[A-Z]/.test(t)) return false;
  return /^(SELECT|WITH|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LEFT JOIN|JOIN|CASE|EVALUATE|DEFINE|VAR|RETURN|let|each|in\b)/.test(t) || /^[\w.$\[\]'"#]+\s*(=|<-|\(|:=|\[|\.\w+\()/.test(t) || /^[\w]+\s+AS\s*\(/i.test(t);
}

/** Splits "RELATED(Product[Category]) returns the category." into the code and the explanation after it. */
export function splitCodeHint(h: string): [string, string] {
  let depth = 0;
  let quote = "";
  for (let i = 0; i < h.length; i++) {
    const ch = h[i];
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (depth === 0 && ch === " " && /[)\]}]$/.test(h.slice(0, i))) {
      const rest = h.slice(i + 1);
      if (/^(—|returns?|keeps?|is|are|as|goes|gives|makes|means|then|so|for|to|with|inside|at|on|in|and|turns|works|finds|counts|adds|removes|sorts|picks|says|shows|of|from|before|after|but|or|instead)\b/.test(rest))
        return [h.slice(0, i), rest];
    }
  }
  return [h, ""];
}
