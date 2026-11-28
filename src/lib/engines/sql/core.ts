/**
 * SQL practice runs on SQLite (compiled to WebAssembly), with a thin layer of
 * T-SQL compatibility so the habits learned transfer to SQL Server sources in
 * Power BI: TOP n, YEAR(), MONTH(), DAY(), LEN(), ISNULL(), DATEDIFF(),
 * DATEADD(), GETDATE(), EOMONTH(), LEFT()/RIGHT(), CHARINDEX(), CONCAT().
 */
import { TABLES } from "@/lib/data/model";

/* Minimal structural types for the parts of sql.js we use. */
export interface SqlDatabase {
  run(sql: string, params?: unknown[]): void;
  exec(sql: string): { columns: string[]; values: unknown[][] }[];
  create_function(name: string, fn: (...args: never[]) => unknown): void;
  close(): void;
}
export interface SqlStatic {
  Database: new () => SqlDatabase;
}

export interface SqlResult {
  columns: string[];
  rows: (string | number | null)[][];
}

function toDate(v: unknown): Date | null {
  if (v === null || v === undefined) return null;
  const s = String(v);
  const d = new Date(s.length === 10 ? s + "T00:00:00Z" : s.replace(" ", "T") + (s.includes("Z") ? "" : "Z"));
  return isNaN(d.getTime()) ? null : d;
}
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function createDatabase(SQL: SqlStatic): SqlDatabase {
  const db = new SQL.Database();
  for (const t of TABLES) {
    const cols = t.columns
      .map((c) => `"${c.name}" ${c.type === "int" || c.type === "bool" ? "INTEGER" : c.type === "number" ? "REAL" : "TEXT"}`)
      .join(", ");
    db.run(`CREATE TABLE "${t.name}" (${cols});`);
    const ph = t.columns.map(() => "?").join(", ");
    db.run("BEGIN");
    for (const r of t.rows) {
      db.run(
        `INSERT INTO "${t.name}" VALUES (${ph})`,
        t.columns.map((c) => {
          const v = r[c.name];
          if (v === undefined) return null;
          if (typeof v === "boolean") return v ? 1 : 0;
          return v;
        }),
      );
    }
    db.run("COMMIT");
  }

  const fn = (name: string, f: (...a: never[]) => unknown) => db.create_function(name, f);
  fn("YEAR", (v: never) => toDate(v)?.getUTCFullYear() ?? null);
  fn("MONTH", (v: never) => (toDate(v) ? toDate(v)!.getUTCMonth() + 1 : null));
  fn("DAY", (v: never) => toDate(v)?.getUTCDate() ?? null);
  fn("LEN", (v: never) => (v === null ? null : String(v).replace(/\s+$/, "").length));
  fn("ISNULL", (a: never, b: never) => (a === null ? b : a));
  fn("GETDATE", () => "2024-12-31");
  fn("LEFT", (s: never, n: never) => (s === null ? null : String(s).slice(0, Number(n))));
  fn("RIGHT", (s: never, n: never) => (s === null ? null : Number(n) <= 0 ? "" : String(s).slice(-Number(n))));
  fn("CHARINDEX", (find: never, s: never) => (s === null ? null : String(s).toLowerCase().indexOf(String(find).toLowerCase()) + 1));
  fn("EOMONTH", (v: never) => {
    const d = toDate(v);
    return d ? iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))) : null;
  });
  fn("DATEFROMPARTS", (y: never, m: never, d: never) => iso(new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)))));
  fn("DATENAME", (part: never, v: never) => {
    const d = toDate(v);
    if (!d) return null;
    const p = String(part).toLowerCase();
    if (p === "month") return ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getUTCMonth()];
    if (p === "weekday") return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()];
    return String(d.getUTCFullYear());
  });
  fn("DATEPART", (part: never, v: never) => {
    const d = toDate(v);
    if (!d) return null;
    const p = String(part).toLowerCase();
    if (p === "year" || p === "yy" || p === "yyyy") return d.getUTCFullYear();
    if (p === "quarter" || p === "q") return Math.floor(d.getUTCMonth() / 3) + 1;
    if (p === "month" || p === "mm" || p === "m") return d.getUTCMonth() + 1;
    if (p === "day" || p === "dd" || p === "d") return d.getUTCDate();
    if (p === "weekday" || p === "dw") return d.getUTCDay() + 1;
    return null;
  });
  fn("DATEDIFF", (part: never, a: never, b: never) => {
    const x = toDate(a);
    const y = toDate(b);
    if (!x || !y) return null;
    const p = String(part).toLowerCase();
    if (p === "day" || p === "dd" || p === "d") return Math.round((y.getTime() - x.getTime()) / 86400000);
    if (p === "month" || p === "mm" || p === "m") return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth();
    if (p === "year" || p === "yy" || p === "yyyy") return y.getUTCFullYear() - x.getUTCFullYear();
    if (p === "week" || p === "wk") return Math.floor(Math.round((y.getTime() - x.getTime()) / 86400000) / 7);
    return null;
  });
  fn("DATEADD", (part: never, n: never, v: never) => {
    const d = toDate(v);
    if (!d) return null;
    const p = String(part).toLowerCase();
    const k = Number(n);
    if (p === "day" || p === "dd" || p === "d") return iso(new Date(d.getTime() + k * 86400000));
    const months = p === "year" || p === "yy" || p === "yyyy" ? k * 12 : p === "quarter" ? k * 3 : k;
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0)).getUTCDate();
    return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, Math.min(d.getUTCDate(), last))));
  });
  return db;
}

/**
 * Rewrite the most common T-SQL-only syntax into SQLite:
 *   SELECT TOP 5 ...           -> SELECT ... LIMIT 5
 *   DATEDIFF(day, a, b)        -> DATEDIFF('day', a, b)   (bare date parts)
 *   CAST(x AS DECIMAL(10,2))   -> fine in SQLite already
 */
export function tsqlToSqlite(sql: string): string {
  let out = sql.replace(/\b(DATEDIFF|DATEADD|DATEPART|DATENAME)\s*\(\s*([A-Za-z]+)\s*,/gi, (_m, f, p) => `${f}('${p}',`);
  out = out.replace(/\bLEN\s*\(/gi, "LEN(");
  out = out.replace(/\bNVARCHAR\b/gi, "TEXT").replace(/\bVARCHAR\b/gi, "TEXT");
  out = out.replace(/\+\s*'([^']*)'/g, "|| '$1'").replace(/'([^']*)'\s*\+/g, "'$1' ||");
  // TOP n (only the outermost SELECT of each statement is handled).
  const statements = splitStatements(out);
  return statements
    .map((st) => {
      const m = st.match(/^(\s*(?:WITH[\s\S]*?\)\s*)?SELECT\s+(?:DISTINCT\s+)?)TOP\s+\(?(\d+)\)?\s+/i);
      if (!m) return st;
      const body = st.replace(/TOP\s+\(?\d+\)?\s+/i, "");
      return /\bLIMIT\b/i.test(body) ? body : body.replace(/;?\s*$/, "") + ` LIMIT ${m[2]}`;
    })
    .join(";\n");
}

function splitStatements(sql: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inStr = false;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (c === "'") inStr = !inStr;
    if (c === ";" && !inStr) {
      if (cur.trim()) out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

export function runSqlOn(db: SqlDatabase, sql: string): SqlResult {
  const cleaned = sql.replace(/--[^\n]*/g, "").trim();
  if (!cleaned) throw new Error("Write a SQL query first, e.g. SELECT * FROM Sales;");
  if (/\b(DROP|DELETE|UPDATE|INSERT|ALTER|CREATE\s+TABLE)\b/i.test(cleaned) && !/^\s*WITH|^\s*SELECT/i.test(cleaned)) {
    // Allowed, but each run starts from a fresh database anyway.
  }
  const res = db.exec(tsqlToSqlite(cleaned));
  if (res.length === 0) return { columns: [], rows: [] };
  const last = res[res.length - 1];
  return { columns: last.columns, rows: last.values as (string | number | null)[][] };
}

export function friendlySqlError(msg: string): string {
  const m = msg.match(/no such column: (.+)/);
  if (m) return `There's no column called ${m[1]}. Check the spelling, and use a table prefix (s.ProductKey) when two tables share a column name.`;
  const t = msg.match(/no such table: (.+)/);
  if (t) return `There's no table called ${t[1]}. Tables: Sales, Product, Customer, Date, Targets, RawOrders.`;
  if (/ambiguous column name: (.+)/.test(msg)) return `${msg} — two joined tables both have this column. Prefix it with the table alias, e.g. s.ProductKey.`;
  if (/misuse of aggregate/.test(msg)) return `${msg} — aggregates (SUM, COUNT…) can't go in WHERE. Filter groups with HAVING instead.`;
  if (/near "(\w+)": syntax error/.test(msg)) return `Syntax error near "${msg.match(/near "(\w+)"/)![1]}". Check commas between columns and the order SELECT → FROM → WHERE → GROUP BY → HAVING → ORDER BY.`;
  return msg;
}
