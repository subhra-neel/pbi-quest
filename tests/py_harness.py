import io, json, sys, math, datetime
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

payload = json.load(sys.stdin)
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

def ser(obj):
    if isinstance(obj, pd.Series):
        name = obj.name if obj.name is not None else "value"
        obj = obj.reset_index() if not isinstance(obj.index, pd.RangeIndex) else obj.to_frame(name=name)
    if isinstance(obj, pd.DataFrame):
        df = obj
        if not isinstance(df.index, pd.RangeIndex) or df.index.name is not None:
            df = df.reset_index()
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
    try:
        exec(job["code"], g)
        r = ser(g["result"]) if "result" in g else None
        results.append({"ok": True, "result": r, "plot": bool(plt.get_fignums())})
    except Exception as e:
        results.append({"ok": False, "error": f"{type(e).__name__}: {e}"})
print(json.dumps(results))
