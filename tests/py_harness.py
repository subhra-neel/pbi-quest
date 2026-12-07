import io, json, sys, math, datetime
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

# Use the exact chart checker the browser worker uses.
_worker = open("public/workers/python-worker.js").read()
_start = _worker.index("from matplotlib.container import BarContainer")
exec(_worker[_start:_worker.index("`);", _start)], globals())
chart_check = globals()["__pbi_chart_check"]
make_xl = globals()["__pbi_make_xl"]
run_cell = globals()["__pbi_run_cell"]

payload = json.load(sys.stdin)
# Run in a folder holding the practice workbooks, like the browser's virtual file system.
import os
if payload.get("workdir"):
    os.chdir(payload["workdir"])
tables_spec = payload["tables"]

def load():
    out = {}
    for name, t in tables_spec.items():
        df = pd.read_csv(io.StringIO(t["csv"]), keep_default_na=True)
        for c in t["dates"]:
            df[c] = pd.to_datetime(df[c])
        for c in t["bools"]:
            df[c] = df[c].astype(bool)
        out[name] = df
    return out

def cell(v):
    if v is None: return None
    if isinstance(v, (pd.Timestamp, datetime.datetime, datetime.date)):
        return None if pd.isna(v) else v.strftime("%Y-%m-%d")
    if isinstance(v, (np.bool_, bool)): return bool(v)
    if isinstance(v, np.integer): return int(v)
    if isinstance(v, (np.floating, float)):
        f = float(v); return None if math.isnan(f) else f
    try:
        if pd.isna(v): return None
    except Exception: pass
    return v if isinstance(v, (int, str)) else str(v)

def meaningful_index(idx):
    # Keep group keys and named indexes; drop plain row numbers (e.g. after sort_values).
    return isinstance(idx, pd.MultiIndex) or idx.name is not None or not pd.api.types.is_integer_dtype(idx)

def ser(obj):
    if isinstance(obj, pd.Series):
        name = obj.name if obj.name is not None else "value"
        obj = obj.reset_index() if meaningful_index(obj.index) else obj.to_frame(name=name).reset_index(drop=True)
    if isinstance(obj, pd.DataFrame):
        df = obj
        df = df.reset_index() if meaningful_index(df.index) else df.reset_index(drop=True)
        cols = [str(c) if not isinstance(c, tuple) else "_".join(str(x) for x in c if str(x)) for c in df.columns]
        return {"kind": "table", "columns": cols, "rows": [[cell(v) for v in r] for r in df.itertuples(index=False, name=None)]}
    return {"kind": "value", "value": cell(obj)}

results = []
for job in payload["jobs"]:
    plt.close("all")
    t = load()
    g = dict(t)
    g["tables"] = t
    g["dataset"] = t.get(job["dataset"]).copy()
    g["xl"] = make_xl(t)
    # The browser worker's globals already hold these (as Python in Excel's do).
    g.update(pd=pd, np=np, plt=plt)
    try:
        if job.get("pyExcel"):
            g["result"] = run_cell(job["code"], g)
        else:
            exec(job["code"], g)
        r = ser(g["result"]) if "result" in g else None
        chk = chart_check(job["check"], g) if job.get("check") else None
        results.append({"ok": True, "result": r, "plot": bool(plt.get_fignums()), "check": chk})
    except Exception as e:
        results.append({"ok": False, "error": f"{type(e).__name__}: {e}"})
print(json.dumps(results))
