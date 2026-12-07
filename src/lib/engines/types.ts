export type Lang = "dax" | "m" | "sql" | "python" | "r";

export type Cell = string | number | boolean | null;

export interface ResultTable {
  columns: string[];
  rows: Cell[][];
  totalRow?: Cell[];
}

export interface RunOutput {
  ok: boolean;
  error?: string;
  /** Main result shown to the learner and used for grading. */
  table?: ResultTable;
  /** Extra result tables (e.g. several EVALUATEs). */
  extra?: ResultTable[];
  /** Printed output or a single value. */
  text?: string;
  /** A chart from Python/R, as a data: URL. */
  image?: string;
  /** Why the chart (or other post-run check) failed, if it did. */
  checkError?: string;
  /** Plain-language causes and fixes for an error. */
  tips?: string[];
  /** Link to the matching entry in the error glossary (/errors/<lang>#id). */
  glossaryHref?: string;
  ms?: number;
}

/** How a challenge's output is produced and compared. */
export interface CheckSpec {
  /** DAX: evaluate measures in a matrix, run a query, or read a calculated column. */
  dax?:
    | { mode: "measure"; measures: string[]; rows: string[]; slicers?: { column: string; values: (string | number | boolean)[] }[]; total?: boolean }
    | { mode: "visual"; measures: string[]; rows: string[]; slicers?: { column: string; values: (string | number | boolean)[] }[] }
    | { mode: "query" }
    | { mode: "column"; column: string };
  /** Python/R: which table arrives as `dataset`, and the variable holding the answer. */
  dataset?: string;
  resultVar?: string;
  /** Python: run like a Python in Excel =PY cell (the last line's value is the result; xl() reads the practice workbook). */
  pyExcel?: boolean;
  /** Compare row order too (default: only when the reference sorts). */
  ordered?: boolean;
  /** Ignore column names, compare values only. */
  ignoreColumnNames?: boolean;
  /** Compare printed output instead of a result table. */
  output?: "text";
  /** Functions/keywords that must appear in the answer. */
  mustUse?: string[];
  /** Functions/keywords that must not appear. */
  mustNotUse?: string[];
  /** Only check that it runs (open-ended exercises, charts). */
  runOnly?: boolean;
  /**
   * Python/R code run after the learner's code to inspect what they built
   * (usually the chart). Python: plain asserts with fig, ax, axes, bars(ax), hexes(...), g.
   * R: .pbi_expect(condition, "message") lines. The first failure is shown as feedback.
   */
  chartCheck?: string;
}

export interface GradeResult {
  pass: boolean;
  message: string;
  details?: string[];
  /** What usually causes this and what to try. */
  tips?: string[];
  user?: RunOutput;
  expected?: RunOutput;
}
