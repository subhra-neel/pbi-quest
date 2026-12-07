/* Runs learner Python (pandas, numpy, matplotlib) in Pyodide, off the main thread. */
const CANDIDATES = [
  "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/",
  "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/",
  "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/",
];

let pyodideReady = null;
let cachedTablesJson = null;

async function boot() {
  let lastErr;
  for (const base of CANDIDATES) {
    try {
      importScripts(base + "pyodide.js");
      const py = await loadPyodide({ indexURL: base });
      await py.loadPackage(["pandas", "matplotlib"]);
      await py.runPythonAsync(`
import io, json, base64, sys, math, datetime
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

def __pbi_load(tables_json):
    spec = json.loads(tables_json)
    out = {}
    for name, t in spec.items():
        df = pd.read_csv(io.StringIO(t["csv"]), keep_default_na=True)
        for c in t["dates"]:
            if c in df.columns:
                df[c] = pd.to_datetime(df[c])
        for c in t["bools"]:
            if c in df.columns:
                df[c] = df[c].astype(bool)
        out[name] = df
    return out

def __pbi_cell(v):
    if v is None:
        return None
    if isinstance(v, (pd.Timestamp, datetime.datetime, datetime.date)):
        try:
            if pd.isna(v):
                return None
        except Exception:
            pass
        return v.strftime("%Y-%m-%d")
    if isinstance(v, (np.bool_, bool)):
        return bool(v)
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        f = float(v)
        return None if math.isnan(f) else f
    try:
        if pd.isna(v):
            return None
    except Exception:
        pass
    return str(v) if not isinstance(v, (int, str)) else v

def __pbi_meaningful_index(idx):
    # Keep group keys and named indexes; drop plain row numbers (e.g. after sort_values).
    return isinstance(idx, pd.MultiIndex) or idx.name is not None or not pd.api.types.is_integer_dtype(idx)

def __pbi_serialize(obj):
    if isinstance(obj, pd.Series):
        name = obj.name if obj.name is not None else "value"
        obj = obj.reset_index() if __pbi_meaningful_index(obj.index) else obj.to_frame(name=name).reset_index(drop=True)
    if isinstance(obj, pd.DataFrame):
        df = obj
        df = df.reset_index() if __pbi_meaningful_index(df.index) else df.reset_index(drop=True)
        cols = [str(c) if not isinstance(c, tuple) else "_".join(str(x) for x in c if str(x)) for c in df.columns]
        rows = [[__pbi_cell(v) for v in r] for r in df.itertuples(index=False, name=None)]
        return {"kind": "table", "columns": cols, "rows": rows[:5000]}
    return {"kind": "value", "value": __pbi_cell(obj) if not isinstance(obj, (list, dict, tuple)) else json.loads(json.dumps(obj, default=str))}

from matplotlib.container import BarContainer
import matplotlib.colors as mcolors

def __pbi_chart_check(src, g):
    # Runs a lesson's chart assertions against the figure the learner drew.
    if not plt.get_fignums():
        return "Draw a chart first: nothing was plotted."
    fig = plt.gcf()
    axes = list(fig.axes)
    def bars(a):
        return [p for c in a.containers if isinstance(c, BarContainer) for p in c]
    def hexes(arts):
        return [mcolors.to_hex(a.get_facecolor() if hasattr(a, "get_facecolor") else a.get_color()) for a in arts]
    ns = {"plt": plt, "np": np, "pd": pd, "fig": fig, "axes": axes, "ax": axes[0] if axes else None, "g": g, "bars": bars, "hexes": hexes, "mcolors": mcolors}
    try:
        exec(src, ns)
        return None
    except AssertionError as e:
        return str(e) or "The chart doesn't match the brief yet."
    except Exception as e:
        return "The checker couldn't read your chart (" + type(e).__name__ + ": " + str(e) + ")."

# ---- Python in Excel stand-in -------------------------------------------
# xl() behaves like Excel's: a single cell gives a value, a range or table a
# DataFrame. The practice workbook has every practice table as an Excel table
# (Sales[#All], Product[Category]...) and as a Power Query connection
# (xl("Invoices")), plus an Inputs sheet with a few assumptions in A1:B5.
import re as __pbi_re, ast as __pbi_ast

__PBI_INPUTS = [["Item", "Value"], ["Growth rate", 0.08], ["Target margin", 0.45], ["Year", 2024], ["Discount cap", 0.15]]

def __pbi_col_index(letters):
    n = 0
    for ch in letters.upper():
        n = n * 26 + (ord(ch) - 64)
    return n - 1

def __pbi_make_xl(tables):
    def xl(ref, headers=False):
        r = str(ref).strip()
        m = __pbi_re.fullmatch(r"([A-Za-z_][A-Za-z0-9_.]*)[[](.+)", r) if r.endswith("]") else None
        if m:
            name, spec = m.group(1), m.group(2)[:-1].strip()
            if name not in tables:
                raise NameError(f"xl(): there's no table called {name}. Tables: {', '.join(tables)}")
            df = tables[name].copy()
            if spec in ("#All",):
                if headers:
                    return df
                top = pd.DataFrame([list(df.columns)], columns=df.columns)
                out = pd.concat([top, df.astype(object)], ignore_index=True)
                out.columns = range(out.shape[1])
                return out
            if spec in ("#Data",):
                out = df.copy()
                out.columns = range(out.shape[1])
                return out
            if spec in ("#Headers",):
                return pd.DataFrame([list(df.columns)])
            col = spec.strip("[]")
            if col not in df.columns:
                raise KeyError(f"xl(): table {name} has no column [{col}]. Columns: {', '.join(map(str, df.columns))}")
            return df[[col]].rename(columns={col: 0}).reset_index(drop=True)
        cell = __pbi_re.fullmatch(r"(?:'?([^'!]+)'?!)?[$]?([A-Za-z]{1,3})[$]?([0-9]+)(?::[$]?([A-Za-z]{1,3})[$]?([0-9]+))?", r)
        if cell:
            sheet = cell.group(1) or "Inputs"
            if sheet != "Inputs":
                raise NameError(f"xl(): there's no sheet called {sheet} in this practice workbook. Use the Inputs sheet (A1:B5) or a table such as Sales[#All].")
            c1, r1 = __pbi_col_index(cell.group(2)), int(cell.group(3)) - 1
            c2 = __pbi_col_index(cell.group(4)) if cell.group(4) else c1
            r2 = int(cell.group(5)) - 1 if cell.group(5) else r1
            def at(i, j):
                return __PBI_INPUTS[i][j] if i < len(__PBI_INPUTS) and j < len(__PBI_INPUTS[i]) else None
            if r1 == r2 and c1 == c2:
                return at(r1, c1)
            grid = [[at(i, j) for j in range(c1, c2 + 1)] for i in range(r1, r2 + 1)]
            if headers:
                return pd.DataFrame(grid[1:], columns=grid[0])
            return pd.DataFrame(grid)
        if r in tables:
            # A Power Query connection: arrives as a DataFrame with its headers.
            return tables[r].copy()
        raise NameError(f"xl(): can't find {r!r}. Use a range like 'A1:B5', a table like 'Sales[#All]', or a query name like 'Invoices'.")
    return xl

def __pbi_run_cell(src, g):
    # Like a =PY cell: run the code, and the value of the last line is the cell's result.
    tree = __pbi_ast.parse(src, "<exec>")
    last = None
    if tree.body and isinstance(tree.body[-1], __pbi_ast.Expr):
        last = __pbi_ast.Expression(tree.body.pop().value)
    exec(compile(tree, "<exec>", "exec"), g)
    return eval(compile(last, "<exec>", "eval"), g) if last is not None else None
`);
      return py;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Couldn't load Python");
}

// Excel support, loaded only when a lesson needs it: openpyxl (pandas uses it
// for .xlsx) and the practice workbooks, placed where code can open them by name.
const WORKBOOKS = ["pedal-and-co.xlsx", "monthly-report.xlsx"];
let openpyxlReady = null;
const workbooksReady = {};

async function prepareExcel(py, code) {
  if (/openpyxl|read_excel|to_excel|ExcelWriter|ExcelFile|load_workbook|\.xlsx/.test(code)) {
    if (!openpyxlReady) {
      openpyxlReady = py.loadPackage(["openpyxl"]).catch(async () => {
        await py.loadPackage(["micropip"]);
        await py.runPythonAsync("import micropip\nawait micropip.install('openpyxl')");
      });
      openpyxlReady.catch(() => (openpyxlReady = null));
    }
    await openpyxlReady;
  }
  for (const name of WORKBOOKS) {
    if (!code.includes(name) || workbooksReady[name]) continue;
    workbooksReady[name] = (async () => {
      const res = await fetch(new URL("/data/" + name, self.location.origin));
      if (!res.ok) throw new Error("Couldn't download " + name + " (" + res.status + ").");
      py.FS.writeFile(name, new Uint8Array(await res.arrayBuffer()));
    })();
    workbooksReady[name].catch(() => delete workbooksReady[name]);
    await workbooksReady[name];
  }
}

self.onmessage = async (ev) => {
  const { id, type, code, tables, dataset, resultVar, check, pyExcel } = ev.data;
  // Cache the practice tables as soon as they arrive, before anything can fail.
  if (tables) cachedTablesJson = JSON.stringify(tables);
  try {
    if (!pyodideReady) pyodideReady = boot();
    const py = await pyodideReady;
    if (type === "warmup") {
      self.postMessage({ id, ok: true, warm: true });
      return;
    }
    await prepareExcel(py, code || "");
    let stdout = "";
    py.setStdout({ batched: (s) => (stdout += s + "\n") });
    py.setStderr({ batched: (s) => (stdout += s + "\n") });
    py.globals.set("__pbi_tables_json", cachedTablesJson);
    py.globals.set("__pbi_check_src", check || null);
    await py.runPythonAsync(`
plt.close("all")
__pbi_t = __pbi_load(__pbi_tables_json)
for __k, __v in __pbi_t.items():
    globals()[__k] = __v
tables = __pbi_t
xl = __pbi_make_xl(__pbi_t)
dataset = __pbi_t.get(${JSON.stringify(dataset || "")}, None)
if dataset is not None:
    dataset = dataset.copy()
for __n in [${JSON.stringify(resultVar || "result")}]:
    globals().pop(__n, None)
`);
    if (pyExcel) {
      // A =PY cell: the last line's value is the result.
      py.globals.set("__pbi_cell_src", code);
      await py.runPythonAsync(`${resultVar || "result"} = __pbi_run_cell(__pbi_cell_src, globals())`);
    } else {
      await py.runPythonAsync(code);
    }
    const out = await py.runPythonAsync(`
__pbi_out = {"result": None, "image": None, "check": None}
if __pbi_check_src:
    __pbi_out["check"] = __pbi_chart_check(__pbi_check_src, globals())
if ${JSON.stringify(resultVar || "result")} in globals():
    __pbi_out["result"] = __pbi_serialize(globals()[${JSON.stringify(resultVar || "result")}])
if plt.get_fignums():
    __buf = io.BytesIO()
    plt.gcf().savefig(__buf, format="png", dpi=144, bbox_inches="tight", facecolor="white")
    __pbi_out["image"] = "data:image/png;base64," + base64.b64encode(__buf.getvalue()).decode()
json.dumps(__pbi_out)
`);
    const parsed = JSON.parse(out);
    self.postMessage({ id, ok: true, stdout, result: parsed.result, image: parsed.image, check: parsed.check });
  } catch (e) {
    let msg = String((e && e.message) || e);
    // Keep only the useful tail of a Python traceback.
    const lines = msg.split("\n").filter((l) => l.trim());
    const userLine = lines.filter((l) => l.includes('File "<exec>"')).pop();
    const last = lines[lines.length - 1] || msg;
    msg = userLine ? `${last}\n(${userLine.trim().replace('File "<exec>", ', "")})` : last;
    self.postMessage({ id, ok: false, error: msg });
  }
};
