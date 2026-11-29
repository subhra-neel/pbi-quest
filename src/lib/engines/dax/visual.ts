/**
 * Visual calculations: DAX that runs on a visual's own matrix rather than the
 * model. The matrix is computed with the normal engine at every level of the
 * row hierarchy (leaf rows, each parent level, the grand total); visual
 * calculations then read and combine those cells.
 *
 * Supported: RUNNINGSUM, MOVINGAVERAGE, PREVIOUS, NEXT, FIRST, LAST,
 * COLLAPSE, COLLAPSEALL, ISATLEVEL, with reset NONE / HIGHESTPARENT /
 * LOWESTPARENT / integer, plus everyday scalar DAX (arithmetic, DIVIDE, IF…).
 * Only the ROWS axis is modelled (the practice visuals have no column groups).
 */
import { DaxError, evaluateGrid, compare, type DaxRun, type Grid, type GridSpec, type Scalar } from "./engine";
import type { Expr } from "./parser";

interface Level {
  keys: Scalar[][];
  values: Map<string, Scalar[]>; // measure name (lower) -> value per row
}

const RESET = new Set(["NONE", "HIGHESTPARENT", "LOWESTPARENT"]);
const AXES = new Set(["ROWS", "COLUMNS", "ROWS COLUMNS", "COLUMNS ROWS"]);

export function evaluateVisual(run: DaxRun, spec: GridSpec): Grid {
  const measureNames = new Set(spec.measures.map((m) => m.toLowerCase()));
  const calcs = run.definitions.filter((d) => d.kind === "measure" && !measureNames.has(d.name.toLowerCase()));
  if (!calcs.length) throw new DaxError("Add a visual calculation, e.g. Running total = RUNNINGSUM([Total Sales]).");
  const calcByName = new Map(calcs.map((c) => [c.name.toLowerCase(), c]));
  const depth = spec.rows.length;
  const rowCols = spec.rows.map((r) => {
    const m = r.match(/^'?([^'[]+)'?\[(.+)\]$/)!;
    return { table: m[1].toLowerCase(), col: m[2].toLowerCase(), name: m[2] };
  });

  // The matrix at every level: 0 = grand total, depth = leaf rows.
  const levels: Level[] = [];
  for (let L = 0; L <= depth; L++) {
    const g = evaluateGrid(run, { measures: spec.measures, rows: spec.rows.slice(0, L), slicers: spec.slicers, total: false });
    const keys = g.rows.map((r) => (L === 0 ? [] : r.slice(0, L)));
    const values = new Map<string, Scalar[]>();
    spec.measures.forEach((m, i) => values.set(m.toLowerCase(), g.rows.map((r) => r[(L === 0 ? 0 : L) + i])));
    levels.push({ keys, values });
  }
  const sameKey = (a: Scalar[], b: Scalar[], n: number) => {
    for (let i = 0; i < n; i++) if (compare(a[i], b[i]) !== 0) return false;
    return true;
  };
  const rowAt = (L: number, prefix: Scalar[]) => levels[L].keys.findIndex((k) => sameKey(k, prefix, L));

  const memo = new Map<string, Scalar>();
  type Env = Map<string, Scalar>;

  const evalAt = (e: Expr, L: number, i: number, env: Env): Scalar => {
    switch (e.k) {
      case "num":
        return e.v;
      case "str":
        return e.v;
      case "col": {
        const name = e.col.toLowerCase();
        if (!e.table) {
          if (env.has(name)) return env.get(name)!;
          const vals = levels[L].values.get(name);
          if (vals) return vals[i] ?? null;
          const calc = calcByName.get(name);
          if (calc) {
            const key = `${name}|${L}|${i}`;
            if (!memo.has(key)) {
              memo.set(key, null); // guards against a calculation referring to itself
              memo.set(key, evalAt(calc.expr, L, i, new Map()));
            }
            return memo.get(key)!;
          }
        }
        const ri = rowCols.findIndex((c) => c.col === name && (!e.table || c.table === e.table.toLowerCase()));
        if (ri >= 0) return ri < L ? levels[L].keys[i][ri] : null;
        throw new DaxError(`[${e.col}] isn't on this visual. Visual calculations can only use the visual's fields: ${[...spec.measures, ...rowCols.map((c) => c.name)].join(", ")}.`);
      }
      case "ident":
        if (env.has(e.name.toLowerCase())) return env.get(e.name.toLowerCase())!;
        throw new DaxError(`Unknown name ${e.name}.`);
      case "var": {
        const inner = new Map(env);
        for (const [n, x] of e.vars) inner.set(n.toLowerCase(), evalAt(x, L, i, inner));
        return evalAt(e.body, L, i, inner);
      }
      case "un": {
        const v = evalAt(e.e, L, i, env);
        if (e.op === "-") return v === null ? null : -num(v);
        if (e.op === "+") return v;
        return !truthy(v);
      }
      case "bin":
        return binary(e.op, evalAt(e.l, L, i, env), evalAt(e.r, L, i, env));
      case "call":
        return call(e, L, i, env);
      default:
        throw new DaxError("That expression isn't supported in a visual calculation here.");
    }
  };

  /** Rows of level L in the same partition as row i, in visual order. */
  const partition = (L: number, i: number, reset: string | number): number[] => {
    let p = 0;
    if (reset === "HIGHESTPARENT") p = Math.min(1, L - 1);
    else if (reset === "LOWESTPARENT") p = L - 1;
    else if (typeof reset === "number") p = reset > 0 ? Math.min(reset, L - 1) : Math.max(0, L - 1 + reset + 1);
    p = Math.max(0, p);
    const keys = levels[L].keys;
    return keys.map((_, j) => j).filter((j) => sameKey(keys[j], keys[i], p));
  };

  /** Split a window function's optional arguments into numbers, reset and flags. */
  const options = (args: Expr[], env: Env, L: number, i: number) => {
    const nums: number[] = [];
    const bools: boolean[] = [];
    let reset: string | number = "NONE";
    for (const a of args) {
      if (a.k === "ident") {
        const n = a.name.toUpperCase();
        if (RESET.has(n)) reset = n;
        else if (AXES.has(n) || n === "KEEP" || n === "DEFAULTVALUE" || n === "FIRST" || n === "LAST") continue;
        else throw new DaxError(`${a.name} isn't a valid option here. Use ROWS, or a reset: HIGHESTPARENT, LOWESTPARENT or NONE.`);
      } else if (a.k === "call" && (a.name === "TRUE" || a.name === "FALSE")) bools.push(a.name === "TRUE");
      else if (a.k === "call" && a.name === "ORDERBY") throw new DaxError("This practice engine orders visual calculations by the visual's rows; leave out ORDERBY.");
      else {
        const v = evalAt(a, L, i, env);
        if (typeof v === "boolean") bools.push(v);
        else nums.push(num(v));
      }
    }
    return { nums, bools, reset };
  };

  const call = (e: Extract<Expr, { k: "call" }>, L: number, i: number, env: Env): Scalar => {
    const a = e.args;
    const S = (k: number) => evalAt(a[k], L, i, env);
    const over = (rows: number[]) => rows.map((j) => evalAt(a[0], L, j, env));
    switch (e.name) {
      case "RUNNINGSUM": {
        const { reset } = options(a.slice(1), env, L, i);
        const part = partition(L, i, reset);
        const vals = over(part.slice(0, part.indexOf(i) + 1)).filter((v) => v !== null);
        return vals.length ? vals.reduce<number>((s, v) => s + num(v), 0) : null;
      }
      case "MOVINGAVERAGE": {
        const { nums, bools, reset } = options(a.slice(1), env, L, i);
        const size = nums[0];
        if (!size || size < 1) throw new DaxError("MOVINGAVERAGE needs a window size, e.g. MOVINGAVERAGE([Total Sales], 3).");
        const includeCurrent = bools[0] ?? true;
        const part = partition(L, i, reset);
        const pos = part.indexOf(i);
        const end = includeCurrent ? pos : pos - 1;
        const vals = over(part.slice(Math.max(0, end - size + 1), end + 1)).filter((v) => v !== null);
        return vals.length ? vals.reduce<number>((s, v) => s + num(v), 0) / vals.length : null;
      }
      case "PREVIOUS":
      case "NEXT": {
        const { nums, reset } = options(a.slice(1), env, L, i);
        const steps = nums[0] ?? 1;
        const part = partition(L, i, reset);
        const j = part.indexOf(i) + (e.name === "PREVIOUS" ? -steps : steps);
        return j >= 0 && j < part.length ? evalAt(a[0], L, part[j], env) : null;
      }
      case "FIRST":
      case "LAST": {
        const { reset } = options(a.slice(1), env, L, i);
        const part = partition(L, i, reset);
        return evalAt(a[0], L, e.name === "FIRST" ? part[0] : part[part.length - 1], env);
      }
      case "COLLAPSE": {
        const { nums } = options(a.slice(1), env, L, i);
        const target = Math.max(0, L - (nums[0] ?? 1));
        const j = rowAt(target, levels[L].keys[i].slice(0, target));
        return j < 0 ? null : evalAt(a[0], target, j, env);
      }
      case "COLLAPSEALL":
        return levels[0].keys.length ? evalAt(a[0], 0, 0, env) : null;
      case "EXPAND":
      case "EXPANDALL":
      case "RANGE":
      case "ROWNUMBER":
      case "RANK":
        throw new DaxError(`${e.name} isn't available in this practice engine; it works in Power BI Desktop.`);
      case "ISATLEVEL": {
        const c = a[0];
        if (!c || c.k !== "col") throw new DaxError("ISATLEVEL needs a field on the rows, e.g. ISATLEVEL([MonthNum]).");
        const ri = rowCols.findIndex((r) => r.col === c.col.toLowerCase());
        return ri >= 0 && ri < L;
      }
      case "DIVIDE": {
        const x = S(0);
        const y = S(1);
        if (y === null || num(y) === 0) return a.length > 2 ? S(2) : null;
        return x === null ? null : num(x) / num(y);
      }
      case "IF": {
        const c = truthy(S(0));
        return c ? S(1) : a.length > 2 ? S(2) : null;
      }
      case "ISBLANK":
        return S(0) === null;
      case "BLANK":
        return null;
      case "TRUE":
        return true;
      case "FALSE":
        return false;
      case "NOT":
        return !truthy(S(0));
      case "AND":
        return truthy(S(0)) && truthy(S(1));
      case "OR":
        return truthy(S(0)) || truthy(S(1));
      case "ABS": {
        const v = S(0);
        return v === null ? null : Math.abs(num(v));
      }
      case "ROUND": {
        const v = S(0);
        const d = a.length > 1 ? num(S(1)) : 0;
        return v === null ? null : Math.round(num(v) * 10 ** d) / 10 ** d;
      }
      case "COALESCE": {
        for (let k = 0; k < a.length; k++) {
          const v = S(k);
          if (v !== null) return v;
        }
        return null;
      }
      case "MAX":
      case "MIN": {
        if (a.length !== 2) throw new DaxError(`In a visual calculation, ${e.name} compares two values: ${e.name}(a, b).`);
        const x = S(0);
        const y = S(1);
        if (x === null) return y;
        if (y === null) return x;
        return (compare(x, y) > 0) === (e.name === "MAX") ? x : y;
      }
      default:
        throw new DaxError(`${e.name} can't be used in a visual calculation here. Try RUNNINGSUM, MOVINGAVERAGE, PREVIOUS, NEXT, FIRST, LAST, COLLAPSE or COLLAPSEALL with arithmetic, DIVIDE and IF.`);
    }
  };

  const leaf = levels[depth];
  const rows = leaf.keys.map((k, i) => [
    ...k,
    ...spec.measures.map((m) => leaf.values.get(m.toLowerCase())![i]),
    ...calcs.map((c) => {
      try {
        return evalAt({ k: "col", col: c.name }, depth, i, new Map());
      } catch (err) {
        if (err instanceof DaxError) throw new DaxError(`In [${c.name}]: ${err.message}`);
        throw err;
      }
    }),
  ]);
  return { columns: [...rowCols.map((c) => c.name), ...spec.measures, ...calcs.map((c) => c.name)], rows };
}

function num(v: Scalar): number {
  if (v === null) return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return v.getTime() / 86_400_000;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isNaN(n)) throw new DaxError(`Can't use the text "${v}" as a number.`);
    return n;
  }
  return v;
}

function truthy(v: Scalar): boolean {
  if (v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  return true;
}

function binary(op: string, l: Scalar, r: Scalar): Scalar {
  switch (op) {
    case "+":
    case "-":
    case "*": {
      if (l === null && r === null) return null;
      const x = num(l);
      const y = num(r);
      return op === "+" ? x + y : op === "-" ? x - y : x * y;
    }
    case "/":
      if (r === null || num(r) === 0) throw new DaxError("Division by zero or blank. Use DIVIDE(a, b), which returns BLANK instead.");
      return l === null ? null : num(l) / num(r);
    case "^":
      return Math.pow(num(l), num(r));
    case "&":
      return `${l ?? ""}${r ?? ""}`;
    case "=":
    case "==":
      return compare(l, r) === 0;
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
    case "&&":
      return truthy(l) && truthy(r);
    case "||":
      return truthy(l) || truthy(r);
    default:
      throw new DaxError(`The operator ${op} isn't supported in a visual calculation here.`);
  }
}
