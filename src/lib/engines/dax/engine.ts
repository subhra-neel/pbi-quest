/**
 * A teaching DAX engine. It implements the parts of DAX that matter for
 * learning it properly: filter context, row context, context transition,
 * CALCULATE filter overwrite / KEEPFILTERS, expanded tables over one-to-many
 * relationships, ALL-family modifiers, iterators, variables, table functions
 * and the common time-intelligence functions.
 *
 * It is not the VertiPaq engine, but the semantics follow DAX's documented
 * rules so that what a learner practises here transfers to Power BI.
 */
import { DaxError, type Definition, type Expr, parseProgram, type Program, functionsUsed } from "./parser";
import { RELATIONSHIPS, TABLES, parseIso, type Relationship } from "@/lib/data/model";

export { DaxError };

// --------------------------------------------------------------------------
// Values
// --------------------------------------------------------------------------

export type Scalar = number | string | boolean | Date | null;

export interface ColInfo {
  name: string; // display name
  lineage?: string; // "table[col]" in lower case, when the column comes from the model
}

export interface RowRef {
  table: string; // lower-case physical table name
  index: number;
}

export class DTable {
  /** Rows of this table are the groups of a visual or SUMMARIZECOLUMNS (for ISINSCOPE). */
  scope?: boolean;
  constructor(
    public cols: ColInfo[],
    public rows: Scalar[][],
    public refs?: (RowRef | null)[],
  ) {}
  colIndexByLineage(lin: string) {
    return this.cols.findIndex((c) => c.lineage === lin);
  }
  colIndexByName(name: string) {
    const n = name.toLowerCase();
    return this.cols.findIndex((c) => c.name.toLowerCase() === n);
  }
}

type Value = Scalar | DTable;

const isTable = (v: Value): v is DTable => v instanceof DTable;

// --------------------------------------------------------------------------
// Model
// --------------------------------------------------------------------------

interface PhysTable {
  name: string; // display name
  key: string; // lower case
  cols: string[];
  rows: Scalar[][];
  colIndex: Map<string, number>; // lower-case col -> index
}

export interface MeasureDef {
  name: string;
  expr: Expr;
  source: string;
}

export class Model {
  tables = new Map<string, PhysTable>();
  rels: Relationship[] = RELATIONSHIPS.map((r) => ({ ...r }));
  measures = new Map<string, MeasureDef>();
  lookup = new Map<string, Map<string, number>>(); // "table[col]" -> key -> row index
  dateTable = "date";
  dateKey = "date[date]";

  constructor() {
    for (const t of TABLES) {
      const cols = t.columns.map((c) => c.name);
      const rows = t.rows.map((r) =>
        t.columns.map((c) => {
          const v = r[c.name];
          if (v === null || v === undefined || v === "") return null;
          if (c.type === "date" && typeof v === "string") return parseIso(v);
          return v as Scalar;
        }),
      );
      this.addTable(t.name, cols, rows);
    }
  }

  addTable(name: string, cols: string[], rows: Scalar[][]) {
    const colIndex = new Map(cols.map((c, i) => [c.toLowerCase(), i]));
    this.tables.set(name.toLowerCase(), { name, key: name.toLowerCase(), cols, rows, colIndex });
  }

  table(name: string): PhysTable {
    const t = this.tables.get(name.toLowerCase());
    if (!t) throw new DaxError(`Can't find a table named '${name}'. Tables: ${[...this.tables.values()].map((x) => x.name).join(", ")}.`);
    return t;
  }

  hasColumn(table: string, col: string) {
    const t = this.tables.get(table.toLowerCase());
    return !!t && t.colIndex.has(col.toLowerCase());
  }

  colLineage(table: string, col: string): string {
    const t = this.table(table);
    const idx = t.colIndex.get(col.toLowerCase());
    if (idx === undefined) {
      throw new DaxError(`Table '${t.name}' has no column [${col}]. Columns: ${t.cols.join(", ")}.`);
    }
    return `${t.key}[${t.cols[idx].toLowerCase()}]`;
  }

  lookupMap(table: string, col: string): Map<string, number> {
    const id = `${table}[${col}]`;
    let m = this.lookup.get(id);
    if (!m) {
      m = new Map();
      const t = this.table(table);
      const ci = t.colIndex.get(col)!;
      t.rows.forEach((r, i) => m!.set(keyOf(r[ci]), i));
      this.lookup.set(id, m);
    }
    return m;
  }

  /** Find the table (lower-case key) that owns a column, for [Col] refs. */
  findColumnOwner(col: string): string | null {
    for (const t of this.tables.values()) if (t.colIndex.has(col.toLowerCase())) return t.key;
    return null;
  }
}

// --------------------------------------------------------------------------
// Filter context
// --------------------------------------------------------------------------

interface Filter {
  cols: string[]; // lineage ids
  tuples: Set<string>; // serialized tuples
  keep?: boolean;
  /** Created by grouping in a visual or SUMMARIZECOLUMNS, so ISINSCOPE is true for its columns. */
  scope?: boolean;
}

interface Ctx {
  filters: Filter[];
  rows: RowCtx[];
  vars: Map<string, Value>;
  /** USERELATIONSHIP overrides, and CROSSFILTER changes (dir set). */
  userel: { fromTable: string; fromCol: string; toTable: string; toCol: string; dir?: "both" | "none" }[];
}

interface RowCtx {
  table: DTable;
  i: number;
}

export function keyOf(v: Scalar): string {
  if (v === null || v === undefined) return "\u0000";
  if (v instanceof Date) return "d" + v.getTime();
  if (typeof v === "number") return "n" + v;
  if (typeof v === "boolean") return "b" + v;
  return "s" + v.toLowerCase(); // DAX comparisons are case-insensitive
}

const tupleKey = (vals: Scalar[]) => vals.map(keyOf).join("\u0001");

// --------------------------------------------------------------------------
// Evaluator
// --------------------------------------------------------------------------

const MAX_STEPS = 4_000_000;

export class Evaluator {
  steps = 0;
  projCache = new WeakMap<Filter, Map<string, Set<string>>>();
  rowsCache = new WeakMap<Filter[], Map<string, number[]>>();

  /** Start a fresh step budget for one top-level evaluation (a visual cell, a query, a column). */
  fresh() {
    this.steps = 0;
  }

  constructor(public model: Model) {}

  tick() {
    if (++this.steps > MAX_STEPS) throw new DaxError("This calculation is taking too long. Look for an iterator inside an iterator over a big table.");
  }

  emptyCtx(): Ctx {
    return { filters: [], rows: [], vars: new Map(), userel: [] };
  }

  // ---- relationships & expanded tables -----------------------------------

  activeRels(from: string, ctx: Ctx) {
    const out: { fromCol: string; toTable: string; toCol: string }[] = [];
    for (const r of this.model.rels) {
      if (r.from.table.toLowerCase() !== from) continue;
      const fromCol = r.from.column.toLowerCase();
      const toTable = r.to.table.toLowerCase();
      const toCol = r.to.column.toLowerCase();
      if (ctx.userel.some((u) => u.dir === "none" && u.fromTable === from && u.fromCol === fromCol && u.toTable === toTable && u.toCol === toCol)) continue;
      const override = ctx.userel.find((u) => !u.dir && u.fromTable === from && u.toTable === toTable);
      const active = override ? override.fromCol === fromCol && override.toCol === toCol : r.active;
      if (active) out.push({ fromCol, toTable, toCol });
    }
    return out;
  }

  /** Columns in the expanded version of a table: its own plus related one-side tables. */
  expandedCols(table: string, ctx: Ctx, seen = new Set<string>()): string[] {
    if (seen.has(table)) return [];
    seen.add(table);
    const t = this.model.table(table);
    const own = t.cols.map((c) => `${t.key}[${c.toLowerCase()}]`);
    for (const r of this.activeRels(table, ctx)) own.push(...this.expandedCols(r.toTable, ctx, seen));
    return own;
  }

  /** Value of an expanded column for a row of a physical table (follows relationships). */
  expandedValue(table: string, row: number, lineage: string, ctx: Ctx): Scalar | undefined {
    const [tName, rest] = splitLineage(lineage);
    const t = this.model.table(table);
    if (tName === table) {
      const ci = t.colIndex.get(rest);
      return ci === undefined ? undefined : t.rows[row][ci];
    }
    for (const r of this.activeRels(table, ctx)) {
      const keyVal = t.rows[row][t.colIndex.get(r.fromCol)!];
      const target = this.model.lookupMap(r.toTable, r.toCol).get(keyOf(keyVal));
      if (target === undefined) {
        if (this.reaches(r.toTable, tName, ctx)) return null;
        continue;
      }
      const v = this.expandedValue(r.toTable, target, lineage, ctx);
      if (v !== undefined) return v;
    }
    return undefined;
  }

  reaches(from: string, to: string, ctx: Ctx): boolean {
    if (from === to) return true;
    return this.activeRels(from, ctx).some((r) => this.reaches(r.toTable, to, ctx));
  }

  projected(f: Filter, cols: string[]): Set<string> {
    const k = cols.join("|");
    let m = this.projCache.get(f);
    if (!m) {
      m = new Map();
      this.projCache.set(f, m);
    }
    let s = m.get(k);
    if (!s) {
      const idx = cols.map((c) => f.cols.indexOf(c));
      s = new Set();
      for (const t of f.tuples) {
        const parts = t.split("\u0001");
        s.add(idx.map((i) => parts[i]).join("\u0001"));
      }
      m.set(k, s);
    }
    return s;
  }

  /** Row indexes of a physical table that survive the filter context. */
  visibleRows(table: string, ctx: Ctx): number[] {
    // The same filter context is often asked for the same table many times
    // (e.g. MAX('Date'[Date]) inside FILTER), so remember the answer.
    const key = table + "|" + ctx.userel.map((u) => `${u.fromTable}.${u.fromCol}.${u.dir ?? ""}`).join(",");
    let bucket = this.rowsCache.get(ctx.filters);
    const hit = bucket?.get(key);
    if (hit) return hit;
    const out = this.computeVisibleRows(table, ctx);
    if (!bucket) {
      bucket = new Map();
      this.rowsCache.set(ctx.filters, bucket);
    }
    bucket.set(key, out);
    return out;
  }

  computeVisibleRows(table: string, ctx: Ctx): number[] {
    const t = this.model.table(table);
    const exp = new Set(this.expandedCols(table, ctx));
    const active: { cols: string[]; set: Set<string> }[] = [];
    for (const f of ctx.filters) {
      const cols = f.cols.filter((c) => exp.has(c));
      if (cols.length === 0) continue;
      active.push({ cols, set: cols.length === f.cols.length ? f.tuples : this.projected(f, cols) });
    }
    const out: number[] = [];
    rows: for (let i = 0; i < t.rows.length; i++) {
      this.tick();
      for (const a of active) {
        const vals = a.cols.map((c) => this.expandedValue(table, i, c, ctx) ?? null);
        if (!a.set.has(tupleKey(vals))) continue rows;
      }
      out.push(i);
    }
    // CROSSFILTER(..., BOTH): the one side only keeps rows that still have visible rows on the many side.
    let res = out;
    for (const u of ctx.userel) {
      if (u.dir !== "both" || u.toTable !== table) continue;
      const many = this.model.table(u.fromTable);
      const fci = many.colIndex.get(u.fromCol)!;
      const sub: Ctx = { ...ctx, userel: ctx.userel.filter((x) => x !== u) };
      const keys = new Set(this.visibleRows(u.fromTable, sub).map((i) => keyOf(many.rows[i][fci])));
      const tci = t.colIndex.get(u.toCol)!;
      res = res.filter((i) => keys.has(keyOf(t.rows[i][tci])));
    }
    return res;
  }

  physicalTable(table: string, ctx: Ctx, rowsIdx?: number[]): DTable {
    const t = this.model.table(table);
    const idx = rowsIdx ?? this.visibleRows(table, ctx);
    return new DTable(
      t.cols.map((c) => ({ name: c, lineage: `${t.key}[${c.toLowerCase()}]` })),
      idx.map((i) => t.rows[i]),
      idx.map((i) => ({ table: t.key, index: i })),
    );
  }

  // ---- filter manipulation ------------------------------------------------

  removeCols(filters: Filter[], cols: Set<string>): Filter[] {
    const out: Filter[] = [];
    for (const f of filters) {
      const keep = f.cols.filter((c) => !cols.has(c));
      if (keep.length === f.cols.length) out.push(f);
      else if (keep.length > 0) out.push({ cols: keep, tuples: this.projected(f, keep) });
    }
    return out;
  }

  /** Turn a table value into a filter (only columns with lineage count). */
  tableToFilter(t: DTable, ctx: Ctx): Filter | null {
    // Rows of a whole physical table filter the expanded table.
    if (t.refs && t.refs.length > 0 && t.refs.every((r) => r) && t.cols.every((c) => c.lineage)) {
      const table = t.refs[0]!.table;
      const own = this.model.table(table);
      const ownCols = own.cols.map((c) => `${own.key}[${c.toLowerCase()}]`);
      if (ownCols.every((c) => t.colIndexByLineage(c) >= 0)) {
        const cols = this.expandedCols(table, ctx);
        const tuples = new Set<string>();
        for (const r of t.refs) tuples.add(tupleKey(cols.map((c) => this.expandedValue(table, r!.index, c, ctx) ?? null)));
        return { cols, tuples };
      }
    }
    const idx: number[] = [];
    const cols: string[] = [];
    t.cols.forEach((c, i) => {
      if (c.lineage && !cols.includes(c.lineage)) {
        idx.push(i);
        cols.push(c.lineage);
      }
    });
    if (cols.length === 0) return null;
    const tuples = new Set<string>();
    for (const r of t.rows) tuples.add(tupleKey(idx.map((i) => r[i])));
    return { cols, tuples };
  }

  /** Context transition: every row context becomes an equivalent filter. */
  contextTransition(ctx: Ctx): Filter[] {
    let filters = ctx.filters;
    for (const rc of ctx.rows) {
      const ref = rc.table.refs?.[rc.i];
      let f: Filter | null = null;
      if (ref) {
        const cols = this.expandedCols(ref.table, ctx);
        f = { cols, tuples: new Set([tupleKey(cols.map((c) => this.expandedValue(ref.table, ref.index, c, ctx) ?? null))]) };
      } else {
        const idx: number[] = [];
        const cols: string[] = [];
        rc.table.cols.forEach((c, i) => {
          if (c.lineage && !cols.includes(c.lineage)) {
            idx.push(i);
            cols.push(c.lineage);
          }
        });
        if (cols.length) f = { cols, tuples: new Set([tupleKey(idx.map((i) => rc.table.rows[rc.i][i]))]), scope: rc.table.scope };
      }
      if (f) {
        filters = this.removeCols(filters, new Set(f.cols));
        filters = [...filters, f];
      }
    }
    return filters;
  }

  // ---- CALCULATE ------------------------------------------------------------

  calculate(expr: Expr | null, filterArgs: Expr[], ctx: Ctx, asTable: boolean): Value {
    // Filter arguments are evaluated in the original context (incl. row context).
    const modifiers: ((fs: Filter[], c: Ctx) => Filter[])[] = [];
    const newFilters: Filter[] = [];
    const userel = [...ctx.userel];

    for (const arg of filterArgs) {
      const a = arg;
      if (a.k === "call" && ["ALL", "REMOVEFILTERS", "ALLEXCEPT", "ALLSELECTED", "ALLNOBLANKROW"].includes(a.name)) {
        modifiers.push((fs, c) => this.removeForAll(a, fs, c));
        continue;
      }
      if (a.k === "call" && a.name === "USERELATIONSHIP") {
        const [x, y] = a.args.map((e) => this.colRefLineage(e));
        const [xt, xc] = splitLineage(x);
        const [yt, yc] = splitLineage(y);
        const rel = this.model.rels.find(
          (r) =>
            (r.from.table.toLowerCase() === xt && r.from.column.toLowerCase() === xc && r.to.table.toLowerCase() === yt && r.to.column.toLowerCase() === yc) ||
            (r.from.table.toLowerCase() === yt && r.from.column.toLowerCase() === yc && r.to.table.toLowerCase() === xt && r.to.column.toLowerCase() === xc),
        );
        if (!rel) throw new DaxError("USERELATIONSHIP needs two columns that have a relationship in the model, e.g. USERELATIONSHIP(Sales[ShipDate], 'Date'[Date]).");
        userel.push({ fromTable: rel.from.table.toLowerCase(), fromCol: rel.from.column.toLowerCase(), toTable: rel.to.table.toLowerCase(), toCol: rel.to.column.toLowerCase() });
        continue;
      }
      if (a.k === "call" && a.name === "CROSSFILTER") {
        if (a.args.length !== 3) throw new DaxError("CROSSFILTER(column1, column2, direction) where direction is BOTH, NONE or ONEWAY.");
        const [x, y] = a.args.slice(0, 2).map((e) => this.colRefLineage(e));
        const [xt, xc] = splitLineage(x);
        const [yt, yc] = splitLineage(y);
        const rel = this.model.rels.find(
          (r) =>
            (r.from.table.toLowerCase() === xt && r.from.column.toLowerCase() === xc && r.to.table.toLowerCase() === yt && r.to.column.toLowerCase() === yc) ||
            (r.from.table.toLowerCase() === yt && r.from.column.toLowerCase() === yc && r.to.table.toLowerCase() === xt && r.to.column.toLowerCase() === xc),
        );
        if (!rel) throw new DaxError("CROSSFILTER needs the two columns of a relationship, e.g. CROSSFILTER(Sales[CustomerKey], Customer[CustomerKey], BOTH).");
        const d = a.args[2].k === "ident" ? a.args[2].name.toUpperCase() : "";
        if (!["BOTH", "NONE", "ONEWAY", "ONEWAY_LEFTFILTERSRIGHT", "ONEWAY_RIGHTFILTERSLEFT"].includes(d)) throw new DaxError("CROSSFILTER's direction must be BOTH, NONE or ONEWAY.");
        if (d === "BOTH" || d === "NONE")
          userel.push({ fromTable: rel.from.table.toLowerCase(), fromCol: rel.from.column.toLowerCase(), toTable: rel.to.table.toLowerCase(), toCol: rel.to.column.toLowerCase(), dir: d === "BOTH" ? "both" : "none" });
        continue;
      }
      let keep = false;
      let inner = a;
      if (a.k === "call" && a.name === "KEEPFILTERS") {
        keep = true;
        inner = a.args[0];
      }
      const t = this.filterArgToTable(inner, ctx);
      const f = this.tableToFilter(t, ctx);
      if (f) {
        f.keep = keep;
        newFilters.push(f);
      }
    }

    const newCtx: Ctx = { ...ctx, userel };
    let filters = this.contextTransition({ ...ctx, userel });
    for (const m of modifiers) filters = m(filters, newCtx);
    for (const f of newFilters) {
      if (!f.keep) {
        // Time intelligence on the date key also clears the rest of the date table.
        if (f.cols.length === 1 && f.cols[0] === this.model.dateKey) {
          filters = this.removeCols(filters, new Set(this.ownCols(this.model.dateTable)));
        }
        filters = this.removeCols(filters, new Set(f.cols));
      }
      filters = [...filters, f];
    }
    const inner: Ctx = { filters, rows: [], vars: ctx.vars, userel };
    if (expr === null) return null;
    const v = this.eval(expr, inner);
    if (asTable) return this.asTable(v);
    return this.toScalar(v);
  }

  ownCols(table: string) {
    const t = this.model.table(table);
    return t.cols.map((c) => `${t.key}[${c.toLowerCase()}]`);
  }

  removeForAll(a: Expr & { k: "call" }, fs: Filter[], ctx: Ctx): Filter[] {
    if (a.args.length === 0) return [];
    if (a.name === "ALLEXCEPT") {
      const table = this.tableName(a.args[0]);
      const keep = new Set(a.args.slice(1).map((e) => this.colRefLineage(e)));
      const remove = new Set(this.expandedCols(table, ctx).filter((c) => !keep.has(c)));
      return this.removeCols(fs, remove);
    }
    const remove = new Set<string>();
    for (const arg of a.args) {
      if (arg.k === "col") remove.add(this.colRefLineage(arg));
      else this.expandedCols(this.tableName(arg), ctx).forEach((c) => remove.add(c));
    }
    if (a.name === "ALLSELECTED") {
      // Restore the selection made outside the visual (the slicers).
      const removed = this.removeCols(fs, remove);
      const outer = (ctx.vars.get("__allselected") as unknown as Filter[] | undefined) ?? [];
      const restore = outer.filter((f) => f.cols.some((c) => remove.has(c)));
      return [...removed, ...restore];
    }
    return this.removeCols(fs, remove);
  }

  filterArgToTable(a: Expr, ctx: Ctx): DTable {
    if (this.isBooleanFilter(a)) {
      const cols = [...new Set(this.colRefsIn(a))];
      if (cols.length === 0) throw new DaxError("A filter argument needs to mention a column, e.g. Product[Color] = \"Red\".");
      const tables = new Set(cols.map((c) => splitLineage(c)[0]));
      if (tables.size > 1) {
        throw new DaxError("A single filter condition can only use columns from one table. Split it into separate filter arguments, or use FILTER().");
      }
      const all = this.allOfColumns(cols, ctx);
      const out: Scalar[][] = [];
      for (let i = 0; i < all.rows.length; i++) {
        const v = this.eval(a, { ...ctx, rows: [...ctx.rows, { table: all, i }] });
        if (truthy(this.toScalar(v))) out.push(all.rows[i]);
      }
      return new DTable(all.cols, out);
    }
    const v = this.eval(a, ctx);
    if (!isTable(v)) throw new DaxError("CALCULATE's filter arguments must be a condition (like Product[Color] = \"Red\") or a table (like FILTER(...) or VALUES(...)).");
    return v;
  }

  isBooleanFilter(e: Expr): boolean {
    if (e.k === "bin") return ["=", "==", "<>", "<", ">", "<=", ">=", "&&", "||", "in"].includes(e.op);
    if (e.k === "un" && e.op === "not") return true;
    if (e.k === "call") return ["AND", "OR", "NOT", "CONTAINSSTRING", "ISBLANK", "SEARCH", "LEFT"].includes(e.name) && this.colRefsIn(e).length > 0;
    return false;
  }

  colRefsIn(e: Expr, acc: string[] = []): string[] {
    switch (e.k) {
      case "col":
        if (e.table || !this.model.measures.has(e.col.toLowerCase())) {
          try {
            acc.push(this.colRefLineage(e));
          } catch {
            /* measure or unknown */
          }
        }
        break;
      case "bin":
        this.colRefsIn(e.l, acc);
        this.colRefsIn(e.r, acc);
        break;
      case "un":
        this.colRefsIn(e.e, acc);
        break;
      case "call":
        e.args.forEach((x) => this.colRefsIn(x, acc));
        break;
    }
    return acc;
  }

  allOfColumns(cols: string[], ctx: Ctx, rowIdx?: number[]): DTable {
    void ctx;
    const [table] = splitLineage(cols[0]);
    const t = this.model.table(table);
    const idx = cols.map((c) => t.colIndex.get(splitLineage(c)[1])!);
    const seen = new Set<string>();
    const rows: Scalar[][] = [];
    for (const r of rowIdx ? rowIdx.map((i) => t.rows[i]) : t.rows) {
      const vals = idx.map((i) => r[i]);
      const k = tupleKey(vals);
      if (!seen.has(k)) {
        seen.add(k);
        rows.push(vals);
      }
    }
    return new DTable(
      cols.map((c) => ({ name: t.cols[t.colIndex.get(splitLineage(c)[1])!], lineage: c })),
      rows,
    );
  }

  // ---- names --------------------------------------------------------------

  colRefLineage(e: Expr): string {
    if (e.k !== "col") throw new DaxError("Expected a column reference like Sales[Quantity].");
    if (e.table) return this.model.colLineage(e.table, e.col);
    const owner = this.model.findColumnOwner(e.col);
    if (!owner) throw new DaxError(`Can't find a column named [${e.col}]. Write it with its table, e.g. Sales[${e.col}].`);
    return this.model.colLineage(owner, e.col);
  }

  tableName(e: Expr): string {
    if (e.k === "ident") return this.model.table(e.name).key;
    throw new DaxError("Expected a table name here, e.g. Sales or 'Date'.");
  }

  // ---- conversions --------------------------------------------------------

  toScalar(v: Value): Scalar {
    if (!isTable(v)) return v;
    if (v.rows.length === 0) return null;
    if (v.rows.length === 1 && v.cols.length === 1) return v.rows[0][0];
    throw new DaxError("A table of multiple values was supplied where a single value was expected. Wrap it in an aggregation such as SUMX, MAXX or COUNTROWS.");
  }

  asTable(v: Value): DTable {
    if (isTable(v)) return v;
    return new DTable([{ name: "Value" }], [[v]]);
  }

  evalScalar(e: Expr, ctx: Ctx): Scalar {
    return this.toScalar(this.eval(e, ctx));
  }

  evalTable(e: Expr, ctx: Ctx): DTable {
    const v = this.eval(e, ctx);
    if (!isTable(v)) throw new DaxError(`${describeExpr(e)} returns a single value, but a table is needed here.`);
    return v;
  }

  num(e: Expr, ctx: Ctx): number | null {
    return toNum(this.evalScalar(e, ctx));
  }

  // ---- main eval ----------------------------------------------------------

  eval(e: Expr, ctx: Ctx): Value {
    this.tick();
    switch (e.k) {
      case "num":
        return e.v;
      case "str":
        return e.v;
      case "tctor": {
        const rows = e.rows.map((r) => r.map((x) => this.evalScalar(x, ctx)));
        const width = Math.max(1, ...rows.map((r) => r.length));
        const cols = width === 1 ? [{ name: "Value" }] : Array.from({ length: width }, (_, i) => ({ name: `Value${i + 1}` }));
        return new DTable(cols, rows);
      }
      case "var": {
        const vars = new Map(ctx.vars);
        let c: Ctx = { ...ctx, vars };
        for (const [name, ex] of e.vars) {
          vars.set(name.toLowerCase(), this.eval(ex, c));
          c = { ...c, vars };
        }
        return this.eval(e.body, c);
      }
      case "ident": {
        if (e.name === "__blank_arg") return null;
        const v = ctx.vars.get(e.name.toLowerCase());
        if (v !== undefined) return v;
        if (this.model.tables.has(e.name.toLowerCase())) return this.physicalTable(e.name.toLowerCase(), ctx);
        throw new DaxError(`"${e.name}" isn't a variable, table or function. If it's a measure, put it in square brackets: [${e.name}].`);
      }
      case "col":
        return this.evalColumn(e, ctx);
      case "un": {
        if (e.op === "not") return !truthy(this.evalScalar(e.e, ctx));
        const v = this.evalScalar(e.e, ctx);
        if (v === null) return null;
        return e.op === "-" ? -(toNum(v) ?? 0) : toNum(v);
      }
      case "bin":
        return this.evalBinary(e, ctx);
      case "call":
        return this.call(e, ctx);
    }
  }

  evalColumn(e: Expr & { k: "col" }, ctx: Ctx): Value {
    // [Name] without a table: measure first, then a column of a row context.
    if (!e.table) {
      const m = this.model.measures.get(e.col.toLowerCase());
      if (m) return this.calculate(m.expr, [], ctx, false);
      for (let i = ctx.rows.length - 1; i >= 0; i--) {
        const rc = ctx.rows[i];
        const idx = rc.table.colIndexByName(e.col);
        if (idx >= 0) return rc.table.rows[rc.i][idx];
      }
      const owner = this.model.findColumnOwner(e.col);
      if (owner) {
        const lin = this.model.colLineage(owner, e.col);
        const v = this.rowContextValue(lin, ctx);
        if (v !== undefined) return v;
        throw noRowContext(`${this.model.table(owner).name}[${e.col}]`);
      }
      throw new DaxError(`Can't find a measure or column named [${e.col}].`);
    }
    // Table[Name] might also be a measure written with its home table.
    if (!this.model.hasColumn(e.table, e.col)) {
      const m = this.model.measures.get(e.col.toLowerCase());
      if (m) return this.calculate(m.expr, [], ctx, false);
      // A column of a table variable: rows carry display names.
      for (let i = ctx.rows.length - 1; i >= 0; i--) {
        const rc = ctx.rows[i];
        const idx = rc.table.colIndexByName(e.col);
        if (idx >= 0) return rc.table.rows[rc.i][idx];
      }
    }
    const lin = this.model.colLineage(e.table, e.col);
    const v = this.rowContextValue(lin, ctx);
    if (v !== undefined) return v;
    throw noRowContext(`${this.model.table(e.table).name}[${e.col}]`);
  }

  rowContextValue(lin: string, ctx: Ctx, skip = 0): Scalar | undefined {
    let skipped = 0;
    for (let i = ctx.rows.length - 1; i >= 0; i--) {
      const rc = ctx.rows[i];
      const idx = rc.table.colIndexByLineage(lin);
      if (idx >= 0) {
        if (skipped++ < skip) continue;
        return rc.table.rows[rc.i][idx];
      }
    }
    return undefined;
  }

  evalBinary(e: Expr & { k: "bin" }, ctx: Ctx): Value {
    if (e.op === "&&") return truthy(this.evalScalar(e.l, ctx)) && truthy(this.evalScalar(e.r, ctx));
    if (e.op === "||") return truthy(this.evalScalar(e.l, ctx)) || truthy(this.evalScalar(e.r, ctx));
    if (e.op === "in") {
      const l = this.evalScalar(e.l, ctx);
      const t = this.evalTable(e.r, ctx);
      return t.rows.some((r) => compare(r[0], l) === 0 && (r[0] === null) === (l === null || l === ""));
    }
    const l = this.evalScalar(e.l, ctx);
    const r = this.evalScalar(e.r, ctx);
    switch (e.op) {
      case "&":
        return toText(l) + toText(r);
      case "+":
        if (l === null && r === null) return null;
        if (l instanceof Date && typeof r === "number") return new Date(l.getTime() + r * 86400000);
        return (toNum(l) ?? 0) + (toNum(r) ?? 0);
      case "-":
        if (l === null && r === null) return null;
        if (l instanceof Date && r instanceof Date) return Math.round((l.getTime() - r.getTime()) / 86400000);
        if (l instanceof Date && typeof r === "number") return new Date(l.getTime() - r * 86400000);
        return (toNum(l) ?? 0) - (toNum(r) ?? 0);
      case "*":
        if (l === null || r === null) return null;
        return (toNum(l) ?? 0) * (toNum(r) ?? 0);
      case "/": {
        if (l === null) return null;
        const d = toNum(r) ?? 0;
        if (d === 0) {
          const n = toNum(l) ?? 0;
          if (n === 0) return NaN;
          throw new DaxError("Division by zero. Use DIVIDE(numerator, denominator) — it returns BLANK instead of an error.");
        }
        return (toNum(l) ?? 0) / d;
      }
      case "^":
        if (l === null) return null;
        return Math.pow(toNum(l) ?? 0, toNum(r) ?? 0);
      case "=":
        return compare(l, r) === 0;
      case "==":
        return (l === null) === (r === null) && compare(l, r) === 0;
      case "<>":
        return compare(l, r) !== 0;
      case "<":
        return compare(l, r) < 0;
      case ">":
        return compare(l, r) > 0;
      case "<=":
        return compare(l, r) <= 0;
      case ">=":
        return compare(l, r) >= 0;
    }
    throw new DaxError(`Unknown operator ${e.op}`);
  }

  // ---- iteration helpers --------------------------------------------------

  iterate(table: DTable, expr: Expr, ctx: Ctx): Scalar[] {
    const out: Scalar[] = [];
    for (let i = 0; i < table.rows.length; i++) {
      out.push(this.evalScalar(expr, { ...ctx, rows: [...ctx.rows, { table, i }] }));
    }
    return out;
  }

  columnValues(e: Expr, ctx: Ctx): Scalar[] {
    const lin = this.colRefLineage(e);
    const [table, col] = splitLineage(lin);
    const t = this.model.table(table);
    const ci = t.colIndex.get(col)!;
    return this.visibleRows(table, ctx).map((i) => t.rows[i][ci]);
  }

  distinctColumn(lin: string, rowIdx: number[] | null, ctx: Ctx): DTable {
    const [table, col] = splitLineage(lin);
    const t = this.model.table(table);
    const ci = t.colIndex.get(col)!;
    const idx = rowIdx ?? this.visibleRows(table, ctx);
    const seen = new Set<string>();
    const rows: Scalar[][] = [];
    for (const i of idx) {
      const v = t.rows[i][ci];
      const k = keyOf(v);
      if (!seen.has(k)) {
        seen.add(k);
        rows.push([v]);
      }
    }
    return new DTable([{ name: t.cols[ci], lineage: lin }], rows);
  }

  /** Dates visible in the filter context for a date column. */
  visibleDates(e: Expr, ctx: Ctx): { lin: string; dates: Date[] } {
    const lin = this.colRefLineage(e);
    const t = this.distinctColumn(lin, null, ctx);
    const dates = t.rows.map((r) => r[0]).filter((d): d is Date => d instanceof Date).sort((a, b) => a.getTime() - b.getTime());
    return { lin, dates };
  }

  allDates(lin: string): Date[] {
    const [table, col] = splitLineage(lin);
    const t = this.model.table(table);
    const ci = t.colIndex.get(col)!;
    return t.rows.map((r) => r[ci]).filter((d): d is Date => d instanceof Date).sort((a, b) => a.getTime() - b.getTime());
  }

  dateTable(lin: string, dates: Date[]): DTable {
    const existing = new Set(this.allDates(lin).map((d) => d.getTime()));
    const seen = new Set<number>();
    const rows: Scalar[][] = [];
    for (const d of dates.sort((a, b) => a.getTime() - b.getTime())) {
      const t = d.getTime();
      if (existing.has(t) && !seen.has(t)) {
        seen.add(t);
        rows.push([d]);
      }
    }
    const [, col] = splitLineage(lin);
    return new DTable([{ name: col.charAt(0).toUpperCase() + col.slice(1), lineage: lin }], rows);
  }

  // ---- function calls -----------------------------------------------------

  call(e: Expr & { k: "call" }, ctx: Ctx): Value {
    const a = e.args;
    const need = (n: number, max = n) => {
      if (a.length < n || a.length > max) {
        throw new DaxError(`${e.name} expects ${n === max ? n : `${n} to ${max}`} argument${max === 1 ? "" : "s"}, but got ${a.length}.`);
      }
    };
    const S = (i: number) => this.evalScalar(a[i], ctx);
    const N = (i: number) => this.num(a[i], ctx);

    switch (e.name) {
      // --- aggregations
      case "SUM":
      case "AVERAGE":
      case "MIN":
      case "MAX":
      case "COUNT":
      case "COUNTA":
      case "COUNTBLANK":
      case "DISTINCTCOUNT":
      case "DISTINCTCOUNTNOBLANK":
      case "MEDIAN":
      case "PRODUCT": {
        if ((e.name === "MIN" || e.name === "MAX") && a.length === 2) {
          const x = S(0);
          const y = S(1);
          if (x === null) return y;
          if (y === null) return x;
          return e.name === "MIN" ? (compare(x, y) <= 0 ? x : y) : compare(x, y) >= 0 ? x : y;
        }
        need(1);
        if (a[0].k !== "col") throw new DaxError(`${e.name} takes a column, e.g. ${e.name}(Sales[Quantity]). To aggregate an expression use ${e.name}X.`);
        return aggregate(e.name, this.columnValues(a[0], ctx));
      }
      case "SUMX":
      case "AVERAGEX":
      case "MINX":
      case "MAXX":
      case "COUNTX":
      case "COUNTAX":
      case "MEDIANX":
      case "PRODUCTX": {
        need(2);
        const t = this.evalTable(a[0], ctx);
        return aggregate(e.name.slice(0, -1), this.iterate(t, a[1], ctx));
      }
      case "CONCATENATEX": {
        need(2, 5);
        let t = this.evalTable(a[0], ctx);
        if (a.length >= 4) t = this.sortTable(t, [{ expr: a[3], desc: a[4] ? this.isDesc(a[4]) : false }], ctx);
        const vals = this.iterate(t, a[1], ctx);
        const sep = a.length >= 3 ? toText(S(2)) : "";
        return vals.map(toText).join(sep);
      }
      case "COUNTROWS": {
        need(0, 1);
        const t = a.length ? this.evalTable(a[0], ctx) : null;
        if (!t) throw new DaxError("COUNTROWS needs a table, e.g. COUNTROWS(Sales).");
        return t.rows.length === 0 ? null : t.rows.length;
      }
      case "RANKX": {
        need(2, 5);
        const t = this.evalTable(a[0], ctx);
        const vals = this.iterate(t, a[1], ctx);
        const value = a.length >= 3 && !isBlankArg(a[2]) ? S(2) : this.evalScalar(a[1], ctx);
        const desc = a.length >= 4 && !isBlankArg(a[3]) ? this.isDesc(a[3]) : true;
        const dense = a.length >= 5 && a[4].k === "ident" && a[4].name.toUpperCase() === "DENSE";
        const sorted = vals.map((v) => toNum(v) ?? -Infinity);
        const target = toNum(value) ?? -Infinity;
        const better = (x: number) => (desc ? x > target : x < target);
        if (dense) return new Set(sorted.filter(better)).size + 1;
        return sorted.filter(better).length + 1;
      }

      // --- CALCULATE family
      case "CALCULATE":
        if (a.length < 1) throw new DaxError("CALCULATE needs an expression, e.g. CALCULATE([Total Sales], Product[Color] = \"Red\").");
        return this.calculate(a[0], a.slice(1), ctx, false);
      case "CALCULATETABLE":
        if (a.length < 1) throw new DaxError("CALCULATETABLE needs a table expression.");
        return this.calculate(a[0], a.slice(1), ctx, true);
      case "RELATEDTABLE": {
        need(1);
        return this.calculate(a[0], [], ctx, true);
      }
      case "KEEPFILTERS":
        return this.eval(a[0], ctx);

      // --- relationships
      case "RELATED": {
        need(1);
        const lin = this.colRefLineage(a[0]);
        for (let i = ctx.rows.length - 1; i >= 0; i--) {
          const ref = ctx.rows[i].table.refs?.[ctx.rows[i].i];
          if (!ref) continue;
          const v = this.expandedValue(ref.table, ref.index, lin, ctx);
          if (v !== undefined) return v;
        }
        throw new DaxError(`RELATED(${describeExpr(a[0])}) needs a row context on a table on the "many" side of a relationship, e.g. inside SUMX(Sales, ...) or a calculated column on Sales.`);
      }
      case "USERELATIONSHIP":
        throw new DaxError("USERELATIONSHIP only works as a filter argument of CALCULATE.");
      case "LOOKUPVALUE": {
        if (a.length < 3) throw new DaxError("LOOKUPVALUE(result_column, search_column, search_value, ...)");
        const resLin = this.colRefLineage(a[0]);
        const [table, col] = splitLineage(resLin);
        const t = this.model.table(table);
        const pairs: [number, Scalar][] = [];
        for (let i = 1; i + 1 < a.length; i += 2) {
          const lin = this.colRefLineage(a[i]);
          pairs.push([t.colIndex.get(splitLineage(lin)[1])!, S(i + 1)]);
        }
        const hits = new Set<string>();
        let val: Scalar = null;
        for (const r of t.rows) {
          if (pairs.every(([ci, v]) => compare(r[ci], v) === 0)) {
            const v = r[t.colIndex.get(col)!];
            hits.add(keyOf(v));
            val = v;
          }
        }
        if (hits.size > 1) throw new DaxError("LOOKUPVALUE found more than one different value.");
        if (hits.size === 0 && a.length % 2 === 0) return S(a.length - 1);
        return val;
      }
      case "EARLIER": {
        need(1, 2);
        const lin = this.colRefLineage(a[0]);
        const n = a.length > 1 ? (N(1) ?? 1) : 1;
        const v = this.rowContextValue(lin, ctx, n);
        if (v === undefined) throw new DaxError("EARLIER needs an outer row context, e.g. inside FILTER within a calculated column.");
        return v;
      }

      // --- filter info
      case "VALUES":
      case "DISTINCT": {
        need(1);
        if (a[0].k === "col") return this.distinctColumn(this.colRefLineage(a[0]), null, ctx);
        const t = this.evalTable(a[0], ctx);
        return e.name === "DISTINCT" ? distinctRows(t) : t;
      }
      case "ALL":
      case "ALLNOBLANKROW":
      case "REMOVEFILTERS": {
        if (a.length === 0) throw new DaxError("ALL needs a table or column(s).");
        if (a[0].k === "col") return this.allOfColumns(a.map((x) => this.colRefLineage(x)), ctx);
        return this.physicalTable(this.tableName(a[0]), ctx, this.model.table(this.tableName(a[0])).rows.map((_, i) => i));
      }
      case "ALLEXCEPT": {
        const table = this.tableName(a[0]);
        const filters = this.removeForAll(e, ctx.filters, ctx);
        return this.physicalTable(table, { ...ctx, filters });
      }
      case "ALLSELECTED": {
        const outer = (ctx.vars.get("__allselected") as unknown as Filter[] | undefined) ?? [];
        const c2: Ctx = { ...ctx, filters: outer };
        if (a.length === 0) return null;
        if (a[0].k === "col") {
          const lins = a.map((x) => this.colRefLineage(x));
          if (lins.length === 1) return this.distinctColumn(lins[0], null, c2);
          if (new Set(lins.map((l) => splitLineage(l)[0])).size > 1) throw new DaxError("ALLSELECTED with several columns needs them all from one table.");
          return this.allOfColumns(lins, c2, this.visibleRows(splitLineage(lins[0])[0], c2));
        }
        return this.physicalTable(this.tableName(a[0]), c2);
      }
      case "ISFILTERED": {
        need(1);
        if (a[0].k === "col") {
          const lin = this.colRefLineage(a[0]);
          return ctx.filters.some((f) => f.cols.length === 1 && f.cols[0] === lin) || ctx.filters.some((f) => f.cols.includes(lin) && !this.isFullRowFilter(f));
        }
        const own = new Set(this.ownCols(this.tableName(a[0])));
        return ctx.filters.some((f) => f.cols.some((c) => own.has(c)) && !this.isFullRowFilter(f));
      }
      case "ISCROSSFILTERED": {
        need(1);
        if (a[0].k === "col") {
          const lin = this.colRefLineage(a[0]);
          const [table] = splitLineage(lin);
          return this.visibleRows(table, ctx).length !== this.model.table(table).rows.length || this.distinctColumn(lin, null, ctx).rows.length !== this.allOfColumns([lin], ctx).rows.length;
        }
        const table = this.tableName(a[0]);
        return this.visibleRows(table, ctx).length !== this.model.table(table).rows.length;
      }
      case "ISINSCOPE": {
        need(1);
        if (a[0].k !== "col") throw new DaxError("ISINSCOPE needs a column, e.g. ISINSCOPE(Product[Product]).");
        const lin = this.colRefLineage(a[0]);
        return ctx.filters.some((f) => f.scope && f.cols.includes(lin));
      }
      case "OFFSET":
      case "INDEX":
      case "WINDOW":
        return this.windowFunction(e.name, a, ctx);
      case "ORDERBY":
      case "PARTITIONBY":
        throw new DaxError(`${e.name} only works inside OFFSET, INDEX or WINDOW.`);
      case "HASONEVALUE": {
        need(1);
        return this.distinctColumn(this.colRefLineage(a[0]), null, ctx).rows.length === 1;
      }
      case "SELECTEDVALUE": {
        need(1, 2);
        const t = this.distinctColumn(this.colRefLineage(a[0]), null, ctx);
        if (t.rows.length === 1) return t.rows[0][0];
        return a.length > 1 ? S(1) : null;
      }

      // --- table functions
      case "FILTER": {
        need(2);
        const t = this.evalTable(a[0], ctx);
        const keep: number[] = [];
        for (let i = 0; i < t.rows.length; i++) {
          if (truthy(this.evalScalar(a[1], { ...ctx, rows: [...ctx.rows, { table: t, i }] }))) keep.push(i);
        }
        return new DTable(t.cols, keep.map((i) => t.rows[i]), t.refs ? keep.map((i) => t.refs![i]) : undefined);
      }
      case "ADDCOLUMNS": {
        if (a.length < 3 || a.length % 2 === 0) throw new DaxError("ADDCOLUMNS(table, \"Name\", expression, ...)");
        const t = this.evalTable(a[0], ctx);
        const names: string[] = [];
        for (let i = 1; i < a.length; i += 2) names.push(this.nameArg(a[i]));
        const rows = t.rows.map((r, ri) => {
          const c = { ...ctx, rows: [...ctx.rows, { table: t, i: ri }] };
          const extra: Scalar[] = [];
          for (let i = 2; i < a.length; i += 2) extra.push(this.evalScalar(a[i], c));
          return [...r, ...extra];
        });
        return new DTable([...t.cols, ...names.map((n) => ({ name: n }))], rows, t.refs);
      }
      case "SELECTCOLUMNS": {
        if (a.length < 2) throw new DaxError("SELECTCOLUMNS(table, \"Name\", expression, ...)");
        const t = this.evalTable(a[0], ctx);
        const cols: ColInfo[] = [];
        const exprs: Expr[] = [];
        for (let i = 1; i < a.length; ) {
          if (a[i].k === "str") {
            const ex = a[i + 1];
            cols.push({ name: (a[i] as { v: string }).v, lineage: ex?.k === "col" ? this.safeLineage(ex) : undefined });
            exprs.push(ex);
            i += 2;
          } else {
            const ex = a[i];
            cols.push({ name: ex.k === "col" ? ex.col : "Value", lineage: ex.k === "col" ? this.safeLineage(ex) : undefined });
            exprs.push(ex);
            i += 1;
          }
        }
        const rows = t.rows.map((_, ri) => exprs.map((x) => this.evalScalar(x, { ...ctx, rows: [...ctx.rows, { table: t, i: ri }] })));
        return new DTable(cols, rows);
      }
      case "SUMMARIZE":
        return this.summarize(a, ctx);
      case "SUMMARIZECOLUMNS":
        return this.summarizeColumns(a, ctx);
      case "TOPN": {
        if (a.length < 2) throw new DaxError("TOPN(n, table, orderBy, [ASC|DESC])");
        const n = N(0) ?? 0;
        const t = this.evalTable(a[1], ctx);
        if (a.length < 3) return new DTable(t.cols, t.rows.slice(0, n), t.refs?.slice(0, n));
        const orders: { expr: Expr; desc: boolean }[] = [];
        for (let i = 2; i < a.length; i += 2) orders.push({ expr: a[i], desc: a[i + 1] ? this.isDesc(a[i + 1]) : true });
        const keys = t.rows.map((_, ri) => orders.map((o) => this.evalScalar(o.expr, { ...ctx, rows: [...ctx.rows, { table: t, i: ri }] })));
        const order = t.rows.map((_, i) => i).sort((x, y) => {
          for (let k = 0; k < orders.length; k++) {
            const c = compare(keys[x][k], keys[y][k]);
            if (c !== 0) return orders[k].desc ? -c : c;
          }
          return 0;
        });
        if (n <= 0) return new DTable(t.cols, []);
        // Ties at the boundary are all included, as in DAX.
        let cut = Math.min(n, order.length);
        while (cut < order.length && orders.every((_, k) => compare(keys[order[cut]][k], keys[order[n - 1]][k]) === 0)) cut++;
        const pick = order.slice(0, cut);
        return new DTable(t.cols, pick.map((i) => t.rows[i]), t.refs ? pick.map((i) => t.refs![i]) : undefined);
      }
      case "CROSSJOIN": {
        let t = this.evalTable(a[0], ctx);
        for (let i = 1; i < a.length; i++) {
          const u = this.evalTable(a[i], ctx);
          const rows: Scalar[][] = [];
          for (const r of t.rows) for (const s of u.rows) rows.push([...r, ...s]);
          t = new DTable([...t.cols, ...u.cols], rows);
        }
        return t;
      }
      case "UNION": {
        const ts = a.map((x) => this.evalTable(x, ctx));
        return new DTable(ts[0].cols.map((c) => ({ name: c.name })), ts.flatMap((t) => t.rows));
      }
      case "INTERSECT":
      case "EXCEPT": {
        need(2);
        const t = this.evalTable(a[0], ctx);
        const u = new Set(this.evalTable(a[1], ctx).rows.map(tupleKey));
        const keep = t.rows.map((r, i) => [r, i] as const).filter(([r]) => (e.name === "INTERSECT" ? u.has(tupleKey(r)) : !u.has(tupleKey(r))));
        return new DTable(t.cols, keep.map(([r]) => r), t.refs ? keep.map(([, i]) => t.refs![i]) : undefined);
      }
      case "INFO.VIEW.RELATIONSHIPS": {
        // The key columns of Power BI's INFO.VIEW.RELATIONSHIPS() (the real one has a few more).
        const disp = (t: string, c: string) => {
          const pt = this.model.table(t);
          return { t: pt.name, c: pt.cols[pt.colIndex.get(c.toLowerCase())!] ?? c };
        };
        const rows = this.model.rels.map((r) => {
          const f = disp(r.from.table, r.from.column);
          const to = disp(r.to.table, r.to.column);
          return [`'${f.t}'[${f.c}] *:1 '${to.t}'[${to.c}]`, r.active, "OneDirection", f.t, f.c, "Many", to.t, to.c, "One"] as Scalar[];
        });
        return new DTable(
          ["Relationship", "IsActive", "CrossFilteringBehavior", "FromTable", "FromColumn", "FromCardinality", "ToTable", "ToColumn", "ToCardinality"].map((name) => ({ name })),
          rows,
        );
      }
      case "ROW": {
        const cols: ColInfo[] = [];
        const vals: Scalar[] = [];
        for (let i = 0; i + 1 < a.length; i += 2) {
          cols.push({ name: this.nameArg(a[i]) });
          vals.push(S(i + 1));
        }
        return new DTable(cols, [vals]);
      }
      case "GENERATESERIES": {
        need(2, 3);
        const start = N(0) ?? 0;
        const end = N(1) ?? 0;
        const step = a.length > 2 ? (N(2) ?? 1) : 1;
        const rows: Scalar[][] = [];
        for (let x = start; step > 0 ? x <= end + 1e-9 : x >= end - 1e-9; x += step) rows.push([Math.round(x * 1e9) / 1e9]);
        return new DTable([{ name: "Value" }], rows);
      }
      case "CALENDAR": {
        need(2);
        const s = toDate(S(0));
        const en = toDate(S(1));
        if (!s || !en) throw new DaxError("CALENDAR needs two dates.");
        const rows: Scalar[][] = [];
        for (let t = s.getTime(); t <= en.getTime(); t += 86400000) rows.push([new Date(t)]);
        return new DTable([{ name: "Date" }], rows);
      }
      case "TREATAS": {
        if (a.length < 2) throw new DaxError("TREATAS(table, column, ...)");
        const t = this.evalTable(a[0], ctx);
        const lins = a.slice(1).map((x) => this.colRefLineage(x));
        if (lins.length !== t.cols.length) throw new DaxError("TREATAS needs one column for each column of the table.");
        return new DTable(lins.map((l, i) => ({ name: t.cols[i].name, lineage: l })), t.rows);
      }
      case "DATATABLE":
        throw new DaxError("DATATABLE isn't supported here; use a table constructor like {(\"A\", 1), (\"B\", 2)}.");

      // --- time intelligence
      case "DATESYTD":
      case "DATESQTD":
      case "DATESMTD": {
        need(1, 2);
        const { lin, dates } = this.visibleDates(a[0], ctx);
        if (dates.length === 0) return this.dateTable(lin, []);
        const last = dates[dates.length - 1];
        let start: Date;
        if (e.name === "DATESYTD") start = utc(last.getUTCFullYear(), 0, 1);
        else if (e.name === "DATESQTD") start = utc(last.getUTCFullYear(), Math.floor(last.getUTCMonth() / 3) * 3, 1);
        else start = utc(last.getUTCFullYear(), last.getUTCMonth(), 1);
        return this.dateTable(lin, this.allDates(lin).filter((d) => d >= start && d <= last));
      }
      case "TOTALYTD":
      case "TOTALQTD":
      case "TOTALMTD": {
        need(2, 3);
        const fn = e.name.replace("TOTAL", "DATES");
        const filters: Expr[] = [{ k: "call", name: fn, args: [a[1]] }];
        if (a.length > 2) filters.push(a[2]);
        return this.calculate(a[0], filters, ctx, false);
      }
      case "SAMEPERIODLASTYEAR": {
        need(1);
        const { lin, dates } = this.visibleDates(a[0], ctx);
        return this.dateTable(lin, shiftDates(dates, -12, "month"));
      }
      case "DATEADD": {
        need(3);
        const { lin, dates } = this.visibleDates(a[0], ctx);
        const n = N(1) ?? 0;
        const unit = intervalArg(a[2]);
        if (unit === "day") return this.dateTable(lin, dates.map((d) => new Date(d.getTime() + n * 86400000)));
        const months = unit === "year" ? n * 12 : unit === "quarter" ? n * 3 : n;
        return this.dateTable(lin, shiftDates(dates, months, "month"));
      }
      case "PARALLELPERIOD": {
        need(3);
        const { lin, dates } = this.visibleDates(a[0], ctx);
        if (!dates.length) return this.dateTable(lin, []);
        const n = N(1) ?? 0;
        const unit = intervalArg(a[2]);
        const months = unit === "year" ? n * 12 : unit === "quarter" ? n * 3 : n;
        const first = dates[0];
        const last = dates[dates.length - 1];
        const grain = unit === "year" ? 12 : unit === "quarter" ? 3 : 1;
        const s0 = Math.floor((first.getUTCFullYear() * 12 + first.getUTCMonth()) / grain) * grain + months;
        const e0 = Math.floor((last.getUTCFullYear() * 12 + last.getUTCMonth()) / grain) * grain + grain - 1 + months;
        return this.dateTable(lin, this.allDates(lin).filter((d) => {
          const m = d.getUTCFullYear() * 12 + d.getUTCMonth();
          return m >= s0 && m <= e0;
        }));
      }
      case "PREVIOUSMONTH":
      case "PREVIOUSQUARTER":
      case "PREVIOUSYEAR":
      case "NEXTMONTH":
      case "NEXTQUARTER":
      case "NEXTYEAR": {
        need(1, 2);
        const { lin, dates } = this.visibleDates(a[0], ctx);
        if (!dates.length) return this.dateTable(lin, []);
        const grain = e.name.endsWith("MONTH") ? 1 : e.name.endsWith("QUARTER") ? 3 : 12;
        const prev = e.name.startsWith("PREVIOUS");
        const anchor = prev ? dates[0] : dates[dates.length - 1];
        const am = Math.floor((anchor.getUTCFullYear() * 12 + anchor.getUTCMonth()) / grain) * grain + (prev ? -grain : grain);
        return this.dateTable(lin, this.allDates(lin).filter((d) => {
          const m = d.getUTCFullYear() * 12 + d.getUTCMonth();
          return m >= am && m < am + grain;
        }));
      }
      case "DATESINPERIOD": {
        need(4);
        const lin = this.colRefLineage(a[0]);
        const start = toDate(S(1));
        if (!start) return this.dateTable(lin, []);
        const n = N(2) ?? 0;
        const unit = intervalArg(a[3]);
        let other: Date;
        if (unit === "day") other = new Date(start.getTime() + n * 86400000);
        else other = addMonths(start, unit === "year" ? n * 12 : unit === "quarter" ? n * 3 : n);
        const [lo, hi] = n < 0 ? [new Date(other.getTime() + 86400000), start] : [start, new Date(other.getTime() - 86400000)];
        return this.dateTable(lin, this.allDates(lin).filter((d) => d >= lo && d <= hi));
      }
      case "DATESBETWEEN": {
        need(3);
        const lin = this.colRefLineage(a[0]);
        const s = toDate(S(1));
        const en = toDate(S(2));
        return this.dateTable(lin, this.allDates(lin).filter((d) => (!s || d >= s) && (!en || d <= en)));
      }
      case "FIRSTDATE":
      case "LASTDATE": {
        need(1);
        const { lin, dates } = this.visibleDates(a[0], ctx);
        if (!dates.length) return this.dateTable(lin, []);
        return this.dateTable(lin, [e.name === "FIRSTDATE" ? dates[0] : dates[dates.length - 1]]);
      }
      case "STARTOFMONTH":
      case "ENDOFMONTH":
      case "STARTOFQUARTER":
      case "ENDOFQUARTER":
      case "STARTOFYEAR":
      case "ENDOFYEAR": {
        need(1, 2);
        const { lin, dates } = this.visibleDates(a[0], ctx);
        if (!dates.length) return this.dateTable(lin, []);
        const d = e.name.startsWith("START") ? dates[0] : dates[dates.length - 1];
        return this.dateTable(lin, [periodEdge(d, e.name)]);
      }
      case "CLOSINGBALANCEMONTH":
      case "CLOSINGBALANCEQUARTER":
      case "CLOSINGBALANCEYEAR":
      case "OPENINGBALANCEMONTH":
      case "OPENINGBALANCEQUARTER":
      case "OPENINGBALANCEYEAR": {
        need(2, 3);
        const { lin, dates } = this.visibleDates(a[1], ctx);
        if (!dates.length) return null;
        const grain = e.name.endsWith("MONTH") ? "MONTH" : e.name.endsWith("QUARTER") ? "QUARTER" : "YEAR";
        const closing = e.name.startsWith("CLOSING");
        // Closing: last day of the period. Opening: the day before the period starts.
        const edge = closing ? periodEdge(dates[dates.length - 1], `ENDOF${grain}`) : new Date(periodEdge(dates[0], `STARTOF${grain}`).getTime() - 86400000);
        const vars = new Map(ctx.vars);
        vars.set("__balance_dates", this.dateTable(lin, [edge]));
        return this.calculate(a[0], [{ k: "ident", name: "__balance_dates" }, ...a.slice(2)], { ...ctx, vars }, false);
      }
      case "LASTNONBLANK":
      case "FIRSTNONBLANK":
      case "LASTNONBLANKVALUE":
      case "FIRSTNONBLANKVALUE": {
        need(2);
        const lin = this.colRefLineage(a[0]);
        const vals = this.distinctColumn(lin, null, ctx);
        const order = vals.rows.map((_, i) => i).sort((x, y) => compare(vals.rows[x][0], vals.rows[y][0]));
        if (e.name.startsWith("LAST")) order.reverse();
        for (const i of order) {
          if (vals.rows[i][0] === null) continue;
          const rowCtx: Ctx = { ...ctx, rows: [...ctx.rows, { table: vals, i }] };
          if (e.name.endsWith("VALUE")) {
            // The ...VALUE variants evaluate in the filter context of that value.
            const v = this.calculate(a[1], [], rowCtx, false) as Scalar;
            if (v !== null) return v;
          } else if (this.evalScalar(a[1], rowCtx) !== null) {
            return new DTable(vals.cols, [vals.rows[i]]);
          }
        }
        return e.name.endsWith("VALUE") ? null : new DTable(vals.cols, []);
      }

      // --- logic
      case "IF": {
        need(2, 3);
        return truthy(S(0)) ? this.eval(a[1], ctx) : a.length > 2 ? this.eval(a[2], ctx) : null;
      }
      case "IFERROR": {
        need(2);
        try {
          const v = this.evalScalar(a[0], ctx);
          if (typeof v === "number" && !isFinite(v)) return S(1);
          return v;
        } catch (err) {
          if (err instanceof DaxError && /too long/.test(err.message)) throw err;
          return S(1);
        }
      }
      case "SWITCH": {
        if (a.length < 3) throw new DaxError("SWITCH(expression, value1, result1, ..., [else])");
        const v = S(0);
        let i = 1;
        for (; i + 1 < a.length; i += 2) {
          const test = S(i);
          if (compare(v, test) === 0 && (v === null) === (test === null)) return this.eval(a[i + 1], ctx);
        }
        return i < a.length ? this.eval(a[i], ctx) : null;
      }
      case "AND":
        need(2);
        return truthy(S(0)) && truthy(S(1));
      case "OR":
        need(2);
        return truthy(S(0)) || truthy(S(1));
      case "NOT":
        need(1);
        return !truthy(S(0));
      case "TRUE":
        return true;
      case "FALSE":
        return false;
      case "BLANK":
        return null;
      case "ISBLANK":
        need(1);
        return S(0) === null;
      case "ISNUMBER":
        return typeof S(0) === "number";
      case "ISTEXT":
        return typeof S(0) === "string";
      case "ISEMPTY":
        need(1);
        return this.evalTable(a[0], ctx).rows.length === 0;
      case "COALESCE": {
        for (let i = 0; i < a.length; i++) {
          const v = S(i);
          if (v !== null) return v;
        }
        return null;
      }
      case "CONTAINSROW": {
        const t = this.evalTable(a[0], ctx);
        const vals = a.slice(1).map((_, i) => S(i + 1));
        return t.rows.some((r) => vals.every((v, i) => compare(r[i], v) === 0));
      }

      // --- math
      case "DIVIDE": {
        need(2, 3);
        const n = S(0);
        const d = toNum(S(1));
        if (d === null || d === 0) return a.length > 2 ? S(2) : null;
        if (n === null) return null;
        return (toNum(n) ?? 0) / d;
      }
      case "ROUND":
      case "ROUNDUP":
      case "ROUNDDOWN": {
        need(1, 2);
        const v = N(0);
        if (v === null) return null;
        const digits = a.length > 1 ? (N(1) ?? 0) : 0;
        const f = Math.pow(10, digits);
        const x = v * f;
        const r = e.name === "ROUND" ? Math.sign(x) * Math.round(Math.abs(x) + 1e-9) : e.name === "ROUNDUP" ? Math.sign(x) * Math.ceil(Math.abs(x) - 1e-9) : Math.trunc(x);
        return r / f;
      }
      case "INT": {
        const v = N(0);
        return v === null ? null : Math.floor(v);
      }
      case "TRUNC": {
        const v = N(0);
        return v === null ? null : Math.trunc(v);
      }
      case "ABS": {
        const v = N(0);
        return v === null ? null : Math.abs(v);
      }
      case "MOD": {
        need(2);
        const x = N(0) ?? 0;
        const y = N(1) ?? 0;
        if (y === 0) throw new DaxError("MOD by zero.");
        return x - y * Math.floor(x / y);
      }
      case "POWER":
        need(2);
        return Math.pow(N(0) ?? 0, N(1) ?? 0);
      case "SQRT": {
        const v = N(0);
        return v === null ? null : Math.sqrt(v);
      }
      case "VALUE": {
        const v = S(0);
        const n = Number(String(v).replace(/,/g, ""));
        if (isNaN(n)) throw new DaxError(`Can't convert "${v}" to a number.`);
        return n;
      }
      case "CURRENCY":
      case "FIXED":
        return N(0);

      // --- text
      case "CONCATENATE":
        need(2);
        return toText(S(0)) + toText(S(1));
      case "LEFT": {
        const s = toText(S(0));
        return s.slice(0, a.length > 1 ? (N(1) ?? 1) : 1);
      }
      case "RIGHT": {
        const s = toText(S(0));
        const n = a.length > 1 ? (N(1) ?? 1) : 1;
        return n <= 0 ? "" : s.slice(-n);
      }
      case "MID": {
        need(3);
        const s = toText(S(0));
        const st = (N(1) ?? 1) - 1;
        return s.slice(st, st + (N(2) ?? 0));
      }
      case "LEN":
        return toText(S(0)).length;
      case "UPPER":
        return toText(S(0)).toUpperCase();
      case "LOWER":
        return toText(S(0)).toLowerCase();
      case "TRIM":
        return toText(S(0)).trim().replace(/\s+/g, " ");
      case "SUBSTITUTE": {
        need(3, 4);
        return toText(S(0)).split(toText(S(1))).join(toText(S(2)));
      }
      case "REPLACE": {
        need(4);
        const s = toText(S(0));
        const st = (N(1) ?? 1) - 1;
        return s.slice(0, st) + toText(S(3)) + s.slice(st + (N(2) ?? 0));
      }
      case "SEARCH":
      case "FIND": {
        need(2, 4);
        const find = toText(S(0));
        const within = toText(S(1));
        const start = a.length > 2 && !isBlankArg(a[2]) ? (N(2) ?? 1) - 1 : 0;
        const idx = e.name === "SEARCH" ? within.toLowerCase().indexOf(find.toLowerCase(), start) : within.indexOf(find, start);
        if (idx < 0) {
          if (a.length > 3) return S(3);
          throw new DaxError(`${e.name} didn't find "${find}". Add a 4th argument to return a value when it's not found.`);
        }
        return idx + 1;
      }
      case "CONTAINSSTRING":
        need(2);
        return toText(S(0)).toLowerCase().includes(toText(S(1)).toLowerCase());
      case "CONTAINSSTRINGEXACT":
        need(2);
        return toText(S(0)).includes(toText(S(1)));
      case "REPT":
        return toText(S(0)).repeat(Math.max(0, N(1) ?? 0));
      case "FORMAT": {
        need(2);
        return formatValue(S(0), toText(S(1)));
      }
      case "UNICHAR":
        return String.fromCodePoint(N(0) ?? 32);

      // --- dates
      case "DATE": {
        need(3);
        return utc(N(0) ?? 1900, (N(1) ?? 1) - 1, N(2) ?? 1);
      }
      case "TODAY":
      case "NOW":
        return utc(2024, 11, 31);
      case "YEAR":
      case "MONTH":
      case "DAY":
      case "QUARTER": {
        const d = toDate(S(0));
        if (!d) return null;
        if (e.name === "YEAR") return d.getUTCFullYear();
        if (e.name === "MONTH") return d.getUTCMonth() + 1;
        if (e.name === "QUARTER") return Math.floor(d.getUTCMonth() / 3) + 1;
        return d.getUTCDate();
      }
      case "WEEKDAY": {
        const d = toDate(S(0));
        if (!d) return null;
        const type = a.length > 1 ? (N(1) ?? 1) : 1;
        const w = d.getUTCDay();
        if (type === 2) return w === 0 ? 7 : w;
        if (type === 3) return w === 0 ? 6 : w - 1;
        return w + 1;
      }
      case "EOMONTH": {
        need(2);
        const d = toDate(S(0));
        if (!d) return null;
        return utc(d.getUTCFullYear(), d.getUTCMonth() + (N(1) ?? 0) + 1, 0);
      }
      case "EDATE": {
        need(2);
        const d = toDate(S(0));
        return d ? addMonths(d, N(1) ?? 0) : null;
      }
      case "DATEDIFF": {
        need(3);
        const s = toDate(S(0));
        const en = toDate(S(1));
        if (!s || !en) return null;
        const unit = intervalArg(a[2]);
        if (unit === "day") return Math.round((en.getTime() - s.getTime()) / 86400000);
        if (unit === "week") return Math.floor(Math.round((en.getTime() - s.getTime()) / 86400000) / 7);
        const months = en.getUTCFullYear() * 12 + en.getUTCMonth() - (s.getUTCFullYear() * 12 + s.getUTCMonth());
        if (unit === "month") return months;
        if (unit === "quarter") return Math.floor((en.getUTCFullYear() * 12 + en.getUTCMonth()) / 3) - Math.floor((s.getUTCFullYear() * 12 + s.getUTCMonth()) / 3);
        return en.getUTCFullYear() - s.getUTCFullYear();
      }
      case "DATEVALUE": {
        const v = S(0);
        const d = toDate(typeof v === "string" ? new Date(v + (v.length === 10 ? "T00:00:00Z" : "")) : v);
        if (!d || isNaN(d.getTime())) throw new DaxError(`Can't read "${v}" as a date.`);
        return d;
      }
    }
    throw new DaxError(`The function ${e.name}() isn't available in this practice engine (or is misspelled).`);
  }

  isFullRowFilter(f: Filter) {
    return f.cols.length > 6;
  }

  safeLineage(e: Expr): string | undefined {
    try {
      return this.colRefLineage(e);
    } catch {
      return undefined;
    }
  }

  nameArg(e: Expr): string {
    if (e.k !== "str") throw new DaxError("New column names must be text in double quotes, e.g. \"Total\".");
    return e.v;
  }

  /**
   * OFFSET / INDEX / WINDOW. The relation's rows are sorted by ORDERBY (and split by PARTITIONBY);
   * the "current" row is found from the current context's values of the relation's columns.
   */
  windowFunction(name: string, a: Expr[], ctx: Ctx): DTable {
    const usage =
      name === "OFFSET"
        ? "OFFSET(delta, relation, ORDERBY(...), [PARTITIONBY(...)])"
        : name === "INDEX"
          ? "INDEX(position, relation, ORDERBY(...), [PARTITIONBY(...)])"
          : "WINDOW(from, REL|ABS, to, REL|ABS, relation, ORDERBY(...), [PARTITIONBY(...)])";
    const nPos = name === "WINDOW" ? 4 : 1;
    if (a.length < nPos + 1) throw new DaxError(`Write it as ${usage}.`);
    const rel = this.evalTable(a[nPos], ctx);
    let orderBy: { expr: Expr; desc: boolean }[] = [];
    let partition: string[] = [];
    for (const x of a.slice(nPos + 1)) {
      if (x.k === "call" && x.name === "ORDERBY") {
        for (let i = 0; i < x.args.length; i++) {
          const next = x.args[i + 1];
          const isDir = next && next.k === "ident" && ["ASC", "DESC"].includes(next.name.toUpperCase());
          orderBy.push({ expr: x.args[i], desc: isDir ? next.name.toUpperCase() === "DESC" : false });
          if (isDir) i++;
        }
      } else if (x.k === "call" && x.name === "PARTITIONBY") partition = x.args.map((c) => this.colRefLineage(c));
      else if (!(x.k === "ident" && x.name === "__blank_arg")) throw new DaxError(`After the relation, ${name} takes ORDERBY(...) and optionally PARTITIONBY(...).`);
    }
    if (!orderBy.length) orderBy = rel.cols.filter((c) => c.lineage).map((c) => ({ expr: { k: "col", table: splitLineage(c.lineage!)[0], col: splitLineage(c.lineage!)[1] } as Expr, desc: false }));
    const empty = new DTable(rel.cols, [], rel.refs ? [] : undefined);
    const keys = rel.rows.map((_, ri) => orderBy.map((o) => this.evalScalar(o.expr, { ...ctx, rows: [...ctx.rows, { table: rel, i: ri }] })));
    const sorted = rel.rows
      .map((_, i) => i)
      .sort((x, y) => {
        for (let k = 0; k < orderBy.length; k++) {
          const c = compare(keys[x][k], keys[y][k]);
          if (c !== 0) return orderBy[k].desc ? -c : c;
        }
        return 0;
      });
    // The current row: each relation column's value from the row context, or its single visible value.
    const current = (lin: string): Scalar | undefined => {
      const rv = this.rowContextValue(lin, ctx);
      if (rv !== undefined) return rv;
      const d = this.distinctColumn(lin, null, ctx);
      return d.rows.length === 1 ? d.rows[0][0] : undefined;
    };
    const linCols = rel.cols.map((c, i) => [c.lineage, i] as const).filter(([l]) => l) as [string, number][];
    const partCols = partition.map((l) => {
      const i = rel.colIndexByLineage(l);
      if (i < 0) throw new DaxError("PARTITIONBY columns must be columns of the relation.");
      return i;
    });
    const want = linCols.map(([l]) => current(l));
    const pick = (idx: number[]) => new DTable(rel.cols, idx.map((i) => rel.rows[i]), rel.refs ? idx.map((i) => rel.refs![i]) : undefined);
    const curRow = want.every((v) => v !== undefined) ? sorted.find((i) => linCols.every(([, ci], k) => compare(rel.rows[i][ci], want[k]!) === 0)) : undefined;
    // Partition: rows sharing the current row's partition values (or, for INDEX/WINDOW ABS without a current row, the only partition).
    let part = sorted;
    if (partCols.length) {
      const pvals = curRow !== undefined ? partCols.map((ci) => rel.rows[curRow][ci]) : partition.map((l) => current(l));
      if (pvals.some((v) => v === undefined)) return empty;
      part = sorted.filter((i) => partCols.every((ci, k) => compare(rel.rows[i][ci], pvals[k]!) === 0));
    }
    const pos = curRow === undefined ? -1 : part.indexOf(curRow);
    if (name === "OFFSET") {
      const d = toNum(this.evalScalar(a[0], ctx)) ?? 0;
      if (pos < 0) return empty;
      const j = pos + d;
      return j >= 0 && j < part.length ? pick([part[j]]) : empty;
    }
    if (name === "INDEX") {
      const p = toNum(this.evalScalar(a[0], ctx)) ?? 0;
      const j = p > 0 ? p - 1 : part.length + p;
      return p !== 0 && j >= 0 && j < part.length ? pick([part[j]]) : empty;
    }
    const mode = (e: Expr) => (e.k === "ident" && e.name.toUpperCase() === "ABS" ? "ABS" : "REL");
    const at = (v: Expr, m: Expr): number | null => {
      const n = toNum(this.evalScalar(v, ctx)) ?? 0;
      if (mode(m) === "ABS") return n > 0 ? n - 1 : part.length + n;
      return pos < 0 ? null : pos + n;
    };
    const from = at(a[0], a[1]);
    const to = at(a[2], a[3]);
    if (from === null || to === null) return empty;
    const lo = Math.max(0, from);
    const hi = Math.min(part.length - 1, to);
    return lo > hi ? empty : pick(part.slice(lo, hi + 1));
  }

  isDesc(e: Expr): boolean {
    if (e.k === "ident") {
      const n = e.name.toUpperCase();
      if (n === "DESC" || n === "__BLANK_ARG") return n === "DESC" || n === "__BLANK_ARG";
      if (n === "ASC") return false;
    }
    if (e.k === "num") return e.v === 0;
    if (e.k === "call" && (e.name === "FALSE" || e.name === "TRUE")) return e.name === "FALSE";
    return true;
  }

  sortTable(t: DTable, orders: { expr: Expr; desc: boolean }[], ctx: Ctx): DTable {
    const keys = t.rows.map((_, ri) => orders.map((o) => this.evalScalar(o.expr, { ...ctx, rows: [...ctx.rows, { table: t, i: ri }] })));
    const order = t.rows.map((_, i) => i).sort((x, y) => {
      for (let k = 0; k < orders.length; k++) {
        const c = compare(keys[x][k], keys[y][k]);
        if (c !== 0) return orders[k].desc ? -c : c;
      }
      return 0;
    });
    return new DTable(t.cols, order.map((i) => t.rows[i]), t.refs ? order.map((i) => t.refs![i]) : undefined);
  }

  summarize(a: Expr[], ctx: Ctx): DTable {
    if (a.length < 2) throw new DaxError("SUMMARIZE(table, groupBy_column, ..., [\"Name\", expression])");
    const t = this.evalTable(a[0], ctx);
    const groupLins: string[] = [];
    let i = 1;
    for (; i < a.length && a[i].k === "col"; i++) groupLins.push(this.colRefLineage(a[i]));
    const ext: [string, Expr][] = [];
    for (; i + 1 < a.length; i += 2) ext.push([this.nameArg(a[i]), a[i + 1]]);
    const groups = new Map<string, Scalar[]>();
    for (let r = 0; r < t.rows.length; r++) {
      const ref = t.refs?.[r];
      const vals = groupLins.map((lin) => {
        const ci = t.colIndexByLineage(lin);
        if (ci >= 0) return t.rows[r][ci];
        if (ref) return this.expandedValue(ref.table, ref.index, lin, ctx) ?? null;
        throw new DaxError("SUMMARIZE can only group by columns of the table or of tables related to it.");
      });
      const k = tupleKey(vals);
      if (!groups.has(k)) groups.set(k, vals);
    }
    const cols: ColInfo[] = groupLins.map((l) => ({ name: displayCol(this.model, l), lineage: l }));
    const base = new DTable(cols, [...groups.values()]);
    const rows = base.rows.map((vals, ri) => {
      const extra = ext.map(([, ex]) => this.calculate(ex, [], { ...ctx, rows: [...ctx.rows, { table: base, i: ri }] }, false) as Scalar);
      return [...vals, ...extra];
    });
    return new DTable([...cols, ...ext.map(([n]) => ({ name: n }))], rows);
  }

  summarizeColumns(a: Expr[], ctx: Ctx): DTable {
    const groupLins: string[] = [];
    const filterTables: DTable[] = [];
    const ext: [string, Expr][] = [];
    let i = 0;
    for (; i < a.length && a[i].k !== "str"; i++) {
      if (a[i].k === "col") groupLins.push(this.colRefLineage(a[i]));
      else filterTables.push(this.filterArgToTable(a[i], ctx));
    }
    for (; i + 1 < a.length; i += 2) ext.push([this.nameArg(a[i]), a[i + 1]]);
    let filters = [...ctx.filters];
    for (const ft of filterTables) {
      const f = this.tableToFilter(ft, ctx);
      if (f) {
        filters = this.removeCols(filters, new Set(f.cols));
        filters.push(f);
      }
    }
    const fctx: Ctx = { ...ctx, filters };
    // Group combinations: existing tuples per table, cross-joined across tables.
    const byTable = new Map<string, string[]>();
    for (const l of groupLins) {
      const [t] = splitLineage(l);
      byTable.set(t, [...(byTable.get(t) ?? []), l]);
    }
    let combos: Scalar[][] = [[]];
    const order: string[] = [];
    for (const [table, lins] of byTable) {
      const t = this.model.table(table);
      const idx = lins.map((l) => t.colIndex.get(splitLineage(l)[1])!);
      const seen = new Map<string, Scalar[]>();
      for (const r of this.visibleRows(table, fctx)) {
        const vals = idx.map((ci) => t.rows[r][ci]);
        seen.set(tupleKey(vals), vals);
      }
      const next: Scalar[][] = [];
      for (const c of combos) for (const v of seen.values()) next.push([...c, ...v]);
      combos = next;
      order.push(...lins);
    }
    const cols: ColInfo[] = order.map((l) => ({ name: displayCol(this.model, l), lineage: l }));
    const base = new DTable(cols, groupLins.length ? combos : [[]]);
    base.scope = true;
    const rows: Scalar[][] = [];
    base.rows.forEach((vals, ri) => {
      const extra = ext.map(([, ex]) => this.calculate(ex, [], { ...fctx, rows: [{ table: base, i: ri }] }, false) as Scalar);
      if (ext.length && extra.every((x) => x === null)) return;
      rows.push([...vals, ...extra]);
    });
    const outCols = [...order.map((l) => ({ name: displayCol(this.model, l), lineage: l })), ...ext.map(([n]) => ({ name: n }))];
    const reordered = rows.map((r) => groupLins.map((l) => r[order.indexOf(l)]).concat(r.slice(order.length)));
    return new DTable(
      [...groupLins.map((l) => outCols[order.indexOf(l)]), ...outCols.slice(order.length)],
      reordered,
    );
  }

  // ---- public entry points ------------------------------------------------

  measureInContext(name: string, filters: Filter[], allSelected: Filter[]): Scalar {
    const m = this.model.measures.get(name.toLowerCase());
    if (!m) throw new DaxError(`There is no measure named [${name}]. Define it like: ${name} = ...`);
    const vars = new Map<string, Value>();
    vars.set("__allselected", allSelected as unknown as Value);
    this.fresh();
    const v = this.eval(m.expr, { filters, rows: [], vars, userel: [] });
    return this.toScalar(v);
  }
}

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

function splitLineage(l: string): [string, string] {
  const i = l.indexOf("[");
  return [l.slice(0, i), l.slice(i + 1, -1)];
}

function displayCol(model: Model, lin: string) {
  const [t, c] = splitLineage(lin);
  const pt = model.table(t);
  return pt.cols[pt.colIndex.get(c)!];
}

function isBlankArg(e: Expr) {
  return e.k === "ident" && e.name === "__blank_arg";
}

function noRowContext(col: string) {
  return new DaxError(
    `A single value for column ${col} can't be determined. A bare column needs a row context — use it inside an iterator (SUMX, FILTER, …) or a calculated column, or aggregate it, e.g. SUM(${col}).`,
  );
}

function describeExpr(e: Expr): string {
  if (e.k === "call") return `${e.name}()`;
  if (e.k === "col") return `${e.table ?? ""}[${e.col}]`;
  return "This expression";
}

export function truthy(v: Scalar): boolean {
  if (v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0 && !isNaN(v);
  if (typeof v === "string") {
    if (v.toLowerCase() === "true") return true;
    if (v.toLowerCase() === "false" || v === "") return false;
    throw new DaxError(`Can't use the text "${v}" as TRUE/FALSE.`);
  }
  return true;
}

export function toNum(v: Scalar): number | null {
  if (v === null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return v.getTime() / 86400000 + 25569;
  const n = Number(v);
  if (v.trim() === "" || isNaN(n)) throw new DaxError(`Can't convert the text "${v}" to a number.`);
  return n;
}

function toText(v: Scalar): string {
  if (v === null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(Math.round(v * 1e10) / 1e10);
  return v;
}

function toDate(v: Scalar): Date | null {
  if (v === null) return null;
  if (v instanceof Date) return v;
  if (typeof v === "number") return new Date((v - 25569) * 86400000);
  if (typeof v === "string") {
    const d = new Date(v.length === 10 ? v + "T00:00:00Z" : v);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** DAX comparison: BLANK equals 0, "" and FALSE; text is case-insensitive. */
export function compare(a: Scalar, b: Scalar): number {
  if (a === null && b === null) return 0;
  if (a === null) return compare(typeof b === "string" ? "" : typeof b === "boolean" ? false : b instanceof Date ? new Date(0) : 0, b);
  if (b === null) return -compare(b, a);
  if (a instanceof Date || b instanceof Date) {
    const x = a instanceof Date ? a.getTime() : (toDate(a)?.getTime() ?? 0);
    const y = b instanceof Date ? b.getTime() : (toDate(b)?.getTime() ?? 0);
    return x - y;
  }
  if (typeof a === "string" && typeof b === "string") {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  if (typeof a === "string" || typeof b === "string") {
    throw new DaxError(`DAX can't compare the text "${typeof a === "string" ? a : b}" with a number. Convert one side, e.g. VALUE() or FORMAT().`);
  }
  const x = toNum(a)!;
  const y = toNum(b)!;
  return x < y ? -1 : x > y ? 1 : 0;
}

function aggregate(fn: string, values: Scalar[]): Scalar {
  if (fn === "COUNTBLANK") return values.filter((v) => v === null || v === "").length || null;
  if (fn === "COUNTA") return values.filter((v) => v !== null).length || null;
  if (fn === "DISTINCTCOUNT") return new Set(values.map(keyOf)).size || null;
  if (fn === "DISTINCTCOUNTNOBLANK") return new Set(values.filter((v) => v !== null).map(keyOf)).size || null;
  const nonBlank = values.filter((v) => v !== null);
  if (fn === "COUNT") return nonBlank.filter((v) => typeof v === "number" || v instanceof Date).length || null;
  if (nonBlank.length === 0) return null;
  if (fn === "MIN" || fn === "MAX") {
    let best = nonBlank[0];
    for (const v of nonBlank) if (fn === "MIN" ? compare(v, best) < 0 : compare(v, best) > 0) best = v;
    return best;
  }
  const nums = nonBlank.map((v) => toNum(v)!);
  if (fn === "SUM") return nums.reduce((s, x) => s + x, 0);
  if (fn === "AVERAGE") return nums.reduce((s, x) => s + x, 0) / nums.length;
  if (fn === "PRODUCT") return nums.reduce((s, x) => s * x, 1);
  if (fn === "MEDIAN") {
    const s = [...nums].sort((x, y) => x - y);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  throw new DaxError(`Unknown aggregation ${fn}`);
}

function distinctRows(t: DTable): DTable {
  const seen = new Set<string>();
  const keep: number[] = [];
  t.rows.forEach((r, i) => {
    const k = tupleKey(r);
    if (!seen.has(k)) {
      seen.add(k);
      keep.push(i);
    }
  });
  return new DTable(t.cols, keep.map((i) => t.rows[i]), t.refs ? keep.map((i) => t.refs![i]) : undefined);
}

function utc(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d));
}

function addMonths(d: Date, n: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return utc(y, m, Math.min(d.getUTCDate(), last));
}

function isMonthEnd(d: Date) {
  return new Date(d.getTime() + 86400000).getUTCDate() === 1;
}

/** Shift dates by months the way DATEADD does: month-ends map to whole month tails. */
function shiftDates(dates: Date[], months: number, _unit: "month"): Date[] {
  void _unit;
  const out: Date[] = [];
  for (const d of dates) {
    const s = addMonths(d, months);
    out.push(s);
    if (isMonthEnd(d)) {
      const last = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0));
      for (let t = s.getTime() + 86400000; t <= last.getTime(); t += 86400000) out.push(new Date(t));
    }
  }
  return out;
}

function intervalArg(e: Expr): "day" | "week" | "month" | "quarter" | "year" {
  const n = (e.k === "ident" ? e.name : e.k === "str" ? e.v : "").toLowerCase();
  if (["day", "week", "month", "quarter", "year"].includes(n)) return n as "day";
  throw new DaxError("The interval must be DAY, MONTH, QUARTER or YEAR.");
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function formatValue(v: Scalar, fmt: string): string {
  if (v === null) return "";
  if (v instanceof Date) {
    const f = fmt.trim();
    const tokens = f.split(/(yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|q)/i);
    return tokens
      .map((tk) => {
        switch (tk.toLowerCase()) {
          case "yyyy":
            return String(v.getUTCFullYear());
          case "yy":
            return String(v.getUTCFullYear()).slice(2);
          case "mmmm":
            return MONTH_NAMES[v.getUTCMonth()];
          case "mmm":
            return MONTH_NAMES[v.getUTCMonth()].slice(0, 3);
          case "mm":
            return String(v.getUTCMonth() + 1).padStart(2, "0");
          case "m":
            return String(v.getUTCMonth() + 1);
          case "dddd":
            return DAY_NAMES[v.getUTCDay()];
          case "ddd":
            return DAY_NAMES[v.getUTCDay()].slice(0, 3);
          case "dd":
            return String(v.getUTCDate()).padStart(2, "0");
          case "d":
            return String(v.getUTCDate());
          case "q":
            return String(Math.floor(v.getUTCMonth() / 3) + 1);
          default:
            return tk;
        }
      })
      .join("");
  }
  const n = typeof v === "number" ? v : Number(v);
  if (isNaN(n)) return String(v);
  const f = fmt.trim();
  const named: Record<string, string> = { percent: "0.00%", currency: "$#,0.00", "fixed": "0.00", standard: "#,0.00", "general number": "" };
  const pattern = named[f.toLowerCase()] ?? f;
  if (pattern === "") return String(n);
  const pct = pattern.includes("%");
  const val = pct ? n * 100 : n;
  const m = pattern.match(/[#0,]*\.?([0#]*)/);
  const decimals = m ? m[1].length : 0;
  const grouped = /[#0],[#0]/.test(pattern);
  let body = Math.abs(val).toFixed(decimals);
  if (grouped) {
    const [int, dec] = body.split(".");
    body = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? "." + dec : "");
  }
  const prefix = pattern.match(/^[^#0,.%]*/)?.[0] ?? "";
  const suffix = pattern.replace(/^[^#0,.%]*[#0,.]*/, "");
  return (val < 0 ? "-" : "") + prefix.replace(/"/g, "") + body + suffix.replace(/"/g, "");
}

// --------------------------------------------------------------------------
// Running programs
// --------------------------------------------------------------------------

export interface GridSpec {
  measures: string[]; // measure names to show as columns
  rows: string[]; // group-by columns like "Product[Category]"
  slicers?: { column: string; values: (string | number | boolean)[] }[];
  total?: boolean;
}

export interface Grid {
  columns: string[];
  rows: Scalar[][];
  totalRow?: Scalar[];
}

export interface DaxRun {
  model: Model;
  ev: Evaluator;
  program: Program;
  definitions: Definition[];
}

/** Load definitions (measures, calculated columns/tables) into a fresh model. */
export function loadProgram(code: string): DaxRun {
  const program = parseProgram(code);
  const model = new Model();
  const ev = new Evaluator(model);
  const defs = program.definitions;
  const seen = new Set<string>();
  for (const d of defs) {
    const k = d.name.toLowerCase();
    if (d.kind === "measure") {
      if (seen.has(k)) throw new DaxError(`The measure [${d.name}] is defined twice.`);
      seen.add(k);
      if (model.findColumnOwner(d.name) && !d.table) {
        // Allowed in Power BI only if the name is unique; keep it simple and warn.
      }
      model.measures.set(k, { name: d.name, expr: d.expr, source: d.source });
    }
  }
  for (const d of defs) {
    if (d.kind === "column") {
      ev.fresh();
      const t = model.table(d.table);
      if (t.colIndex.has(d.name.toLowerCase())) throw new DaxError(`Table '${t.name}' already has a column named [${d.name}].`);
      const dt = ev.physicalTable(t.key, ev.emptyCtx(), t.rows.map((_, i) => i));
      const vals: Scalar[] = [];
      for (let i = 0; i < t.rows.length; i++) {
        vals.push(ev.evalScalar(d.expr, { ...ev.emptyCtx(), rows: [{ table: dt, i }] }));
      }
      t.cols.push(d.name);
      t.colIndex.set(d.name.toLowerCase(), t.cols.length - 1);
      t.rows.forEach((r, i) => r.push(vals[i]));
      model.lookup.clear();
    } else if (d.kind === "table") {
      const v = ev.evalTable(d.expr, ev.emptyCtx());
      model.addTable(d.name, v.cols.map((c) => c.name), v.rows.map((r) => [...r]));
    }
  }
  return { model, ev, program, definitions: defs };
}

function slicerFilters(ev: Evaluator, spec: GridSpec): Filter[] {
  const out: Filter[] = [];
  for (const s of spec.slicers ?? []) {
    const lin = colSpecLineage(ev.model, s.column);
    const vals = s.values.map((v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? parseIso(v) : v));
    out.push({ cols: [lin], tuples: new Set(vals.map((v) => tupleKey([v as Scalar]))) });
  }
  return out;
}

export function colSpecLineage(model: Model, spec: string): string {
  const m = spec.match(/^'?([^'[]+)'?\[(.+)\]$/);
  if (!m) throw new DaxError(`Bad column spec ${spec}`);
  return model.colLineage(m[1].trim(), m[2]);
}

/** Evaluate measures in a matrix visual: one row per group plus an optional total. */
export function evaluateGrid(run: DaxRun, spec: GridSpec): Grid {
  const { ev, model } = run;
  const slicers = slicerFilters(ev, spec);
  const groupLins = spec.rows.map((r) => colSpecLineage(model, r));
  const columns = [...spec.rows.map((r) => r.replace(/^.*\[(.+)\]$/, "$1")), ...spec.measures];
  const rows: Scalar[][] = [];
  if (groupLins.length) {
    // Distinct combinations from each column's own table (like a matrix does).
    const tbl = ev.summarizeColumns(
      groupLins.map((l) => {
        const [t, c] = l.slice(0, -1).split("[");
        return { k: "col", table: model.table(t).name, col: model.table(t).cols[model.table(t).colIndex.get(c)!] } as Expr;
      }),
      { ...ev.emptyCtx(), filters: slicers },
    );
    const sorted = [...tbl.rows].sort((a, b) => {
      for (let i = 0; i < a.length; i++) {
        const c = sortKeyCompare(model, groupLins[i], a[i], b[i]);
        if (c !== 0) return c;
      }
      return 0;
    });
    for (const g of sorted) {
      const f: Filter = { cols: groupLins, tuples: new Set([tupleKey(g)]), scope: true };
      const vals = spec.measures.map((m) => ev.measureInContext(m, [...slicers, f], slicers));
      if (vals.every((v) => v === null)) continue;
      rows.push([...g, ...vals]);
    }
  }
  const totalRow = spec.total !== false || !groupLins.length ? [...groupLins.map(() => "Total" as Scalar), ...spec.measures.map((m) => ev.measureInContext(m, slicers, slicers))] : undefined;
  if (!groupLins.length) return { columns: spec.measures, rows: [totalRow!.slice(groupLins.length)] };
  return { columns, rows, totalRow };
}

/** Months sort by their number, not alphabetically, like "Sort by column" in Power BI. */
function sortKeyCompare(model: Model, lin: string, a: Scalar, b: Scalar) {
  if (lin === "date[month]") {
    const order = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    return order.indexOf(String(a).toLowerCase()) - order.indexOf(String(b).toLowerCase());
  }
  if (lin === "date[weekday]") {
    const order = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
    return order.indexOf(String(a).toLowerCase()) - order.indexOf(String(b).toLowerCase());
  }
  void model;
  return compare(a, b);
}

export interface QueryResult {
  columns: string[];
  rows: Scalar[][];
}

/** Run every EVALUATE in a DAX query and return the results. */
export function runQueries(run: DaxRun): QueryResult[] {
  const { ev, program } = run;
  const vars = new Map<string, Value>();
  for (const d of run.definitions) if (d.kind === "var") vars.set(d.name.toLowerCase(), ev.eval(d.expr, { ...ev.emptyCtx(), vars }));
  return program.queries.map((q) => {
    ev.fresh();
    let t = ev.evalTable(q.expr, { ...ev.emptyCtx(), vars });
    if (q.orderBy.length) t = ev.sortTable(t, q.orderBy, { ...ev.emptyCtx(), vars });
    const names = t.cols.map((c) => (c.lineage ? `${displayTable(run.model, c.lineage)}[${c.name}]` : `[${c.name}]`));
    return { columns: names, rows: t.rows };
  });
}

function displayTable(model: Model, lin: string) {
  return model.table(splitLineage(lin)[0]).name;
}

/** Calculated column values for every row of a table. */
export function columnValues(run: DaxRun, spec: string): QueryResult {
  const m = spec.match(/^'?([^'[]+)'?\[(.+)\]$/);
  if (!m) throw new DaxError(`Bad column spec ${spec}`);
  const t = run.model.table(m[1]);
  const ci = t.colIndex.get(m[2].toLowerCase());
  if (ci === undefined) throw new DaxError(`Create the calculated column ${spec}: write ${spec} = <expression>.`);
  const keyCol = t.cols[0];
  return { columns: [keyCol, t.cols[ci]], rows: t.rows.map((r) => [r[0], r[ci]]) };
}

export function functionsInProgram(code: string): Set<string> {
  const p = parseProgram(code);
  const s = new Set<string>();
  for (const d of p.definitions) functionsUsed(d.expr, s);
  for (const q of p.queries) functionsUsed(q.expr, s);
  return s;
}

/** First or last day of the month / quarter / year containing d. */
function periodEdge(d: Date, kind: string): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const q = Math.floor(m / 3) * 3;
  switch (kind) {
    case "STARTOFMONTH":
      return utc(y, m, 1);
    case "ENDOFMONTH":
      return utc(y, m + 1, 0);
    case "STARTOFQUARTER":
      return utc(y, q, 1);
    case "ENDOFQUARTER":
      return utc(y, q + 3, 0);
    case "STARTOFYEAR":
      return utc(y, 0, 1);
    default:
      return utc(y, 11, 31);
  }
}
