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
`);
      return py;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Couldn't load Python");
}

self.onmessage = async (ev) => {
  const { id, type, code, tables, dataset, resultVar, check } = ev.data;
  // Cache the practice tables as soon as they arrive, before anything can fail.
  if (tables) cachedTablesJson = JSON.stringify(tables);
  try {
    if (!pyodideReady) pyodideReady = boot();
    const py = await pyodideReady;
    if (type === "warmup") {
      self.postMessage({ id, ok: true, warm: true });
      return;
    }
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
dataset = __pbi_t.get(${JSON.stringify(dataset || "")}, None)
if dataset is not None:
    dataset = dataset.copy()
for __n in [${JSON.stringify(resultVar || "result")}]:
    globals().pop(__n, None)
`);
    await py.runPythonAsync(code);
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
