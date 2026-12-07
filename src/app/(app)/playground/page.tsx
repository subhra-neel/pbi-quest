"use client";
import { useEffect, useState } from "react";
import { CodeEditor } from "@/components/code-editor";
import { RunResult } from "@/components/result-view";
import { DataPreview } from "@/components/data-preview";
import { UserDataPanel } from "@/components/user-data-panel";
import { LangMark } from "@/components/lang-mark";
import { IconPlay } from "@/components/icons";
import type { CheckSpec, Lang, RunOutput } from "@/lib/engines/types";
import { isWarm, runCode, warmUp } from "@/lib/engines/run";
import { LANGS, LANG_META } from "@/lib/langs";
import { getProgress, update } from "@/lib/store";
import { TABLES, type SourceTable } from "@/lib/data/model";
import { parseProgram } from "@/lib/engines/dax/parser";

const SAMPLES: Record<Lang, string> = {
  dax: `Total Sales = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])
Sales PY = CALCULATE([Total Sales], SAMEPERIODLASTYEAR('Date'[Date]))
YoY % = DIVIDE([Total Sales] - [Sales PY], [Sales PY])
Stock Value = CALCULATE(SUMX(Inventory, Inventory[ClosingUnits] * Inventory[UnitCost]), LASTDATE('Date'[Date]))

// Or write a query instead:
// EVALUATE TOPN(5, VALUES(Product[Product]), [Total Sales])`,
  m: `let
    Source = Sales,
    Merged = Table.NestedJoin(Source, {"ProductKey"}, Product, {"ProductKey"}, "P", JoinKind.LeftOuter),
    Expanded = Table.ExpandTableColumn(Merged, "P", {"Category"}),
    Grouped = Table.Group(Expanded, {"Category"}, {{"Units", each List.Sum([Quantity]), type number}})
in
    Grouped`,
  sql: `SELECT p.Category, YEAR(s.OrderDate) AS Yr, SUM(s.Quantity * s.UnitPrice) AS Revenue
FROM Sales s
JOIN Product p ON p.ProductKey = s.ProductKey
GROUP BY p.Category, YEAR(s.OrderDate)
ORDER BY p.Category, Yr;`,
  python: `# dataset = Sales; Product, Customer, Date, Targets, RawOrders are also loaded
df = dataset.merge(Product[["ProductKey", "Category"]], on="ProductKey")
df["Revenue"] = df["Quantity"] * df["UnitPrice"]
result = df.groupby("Category", as_index=False)["Revenue"].sum()

import matplotlib.pyplot as plt
plt.bar(result["Category"], result["Revenue"])
plt.title("Revenue by category")`,
  r: `# dataset = Sales; Product, Customer, Date, Targets, RawOrders are also loaded
m <- merge(dataset, Product[, c("ProductKey", "Category")], by = "ProductKey")
m$Revenue <- m$Quantity * m$UnitPrice
result <- aggregate(Revenue ~ Category, data = m, FUN = sum)
barplot(result$Revenue, names.arg = result$Category, main = "Revenue by category")`,
};

const GROUPABLE = [
  ...TABLES.filter((t) => ["Product", "Customer", "Date", "Sales", "Account"].includes(t.name)).flatMap((t) =>
    t.columns.filter((c) => (c.type === "text" && c.name !== "OrderID") || c.name === "Year" || c.name === "MonthNum").map((c) => `${t.name}[${c.name}]`),
  ),
  "PurchaseOrders[Supplier]",
  "Invoices[Terms]",
  "CashTransactions[Activity]",
  "CashTransactions[Type]",
];

export default function Playground() {
  const [lang, setLang] = useState<Lang>("dax");
  const [src, setSrc] = useState(SAMPLES.dax);
  const [out, setOut] = useState<RunOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState("Product[Category]");
  const [dataset, setDataset] = useState("Sales");
  const [userTables, setUserTablesState] = useState<SourceTable[]>([]);
  const userGroupable = userTables.flatMap((t) => t.columns.filter((c) => c.type === "text" || c.type === "date" || c.type === "bool").map((c) => `${t.name}[${c.name}]`));

  useEffect(() => {
    if (!isWarm(lang)) warmUp(lang).catch(() => {});
  }, [lang]);

  // Restore the saved draft once on the client.
  useEffect(() => {
    const draft = getProgress().drafts.dax;
    if (draft) queueMicrotask(() => setSrc(draft));
  }, []);

  const switchLang = (l: Lang) => {
    setLang(l);
    setSrc(getProgress().drafts[l] ?? SAMPLES[l]);
    setOut(null);
  };

  const save = (v: string) => {
    setSrc(v);
    update((p) => ({ ...p, drafts: { ...p.drafts, [lang]: v } }));
  };

  const run = async () => {
    setBusy(true);
    let spec: CheckSpec = { dataset };
    if (lang === "dax") {
      try {
        const prog = parseProgram(src);
        const measures = prog.definitions.filter((d) => d.kind === "measure").map((d) => d.name);
        if (!prog.queries.length && measures.length) spec = { dax: { mode: "measure", measures, rows: rows ? [rows] : [], total: true } };
      } catch {
        /* the runner will report the parse error */
      }
    }
    setOut(await runCode(lang, src, spec));
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[2rem] font-bold">Playground</h1>
        <p className="max-w-[64ch] text-muted">Free practice against the bike-shop model, or load your own CSV or Excel file below and analyse it in any of the five languages. Everything runs in your browser; your code is kept as a draft per language.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Language">
        {LANGS.map((l) => (
          <button key={l} type="button" role="tab" aria-selected={lang === l} onClick={() => switchLang(l)} className={`flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-sm font-semibold ${lang === l ? "border-ink bg-surface" : "border-transparent text-muted hover:text-ink"}`}>
            <LangMark lang={l} size={22} />
            {LANG_META[l].label}
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <CodeEditor key={lang} lang={lang} value={src} onChange={save} onRun={run} minHeight={300} ariaLabel={`${LANG_META[lang].label} playground`} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={run} disabled={busy} className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-on-accent disabled:opacity-50" style={{ background: LANG_META[lang].color }}>
              <IconPlay size={14} />
              {busy ? "Running…" : "Run"}
            </button>
            {lang === "dax" && (
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted">Matrix rows</span>
                <select value={rows} onChange={(e) => setRows(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1">
                  <option value="">(none — card)</option>
                  {[...userGroupable, ...GROUPABLE].map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
            )}
            {(lang === "python" || lang === "r") && (
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted">dataset =</span>
                <select value={dataset} onChange={(e) => setDataset(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1">
                  {[...userTables, ...TABLES.filter((t) => t.area !== "user")].map((t) => (
                    <option key={t.name}>{t.name}</option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" onClick={() => save(SAMPLES[lang])} className="ml-auto text-sm text-muted underline underline-offset-2 hover:text-ink">
              Load example
            </button>
          </div>
        </div>
        <div className="min-w-0">{out ? <RunResult out={out} /> : <div className="grid h-full min-h-[200px] place-items-center rounded-xl border border-dashed border-line-strong text-sm text-muted">Press Run (or Ctrl/⌘ + Enter).</div>}</div>
      </div>
      <UserDataPanel
        lang={lang}
        onChange={(ts) => {
          setUserTablesState(ts);
          if (!ts.some((t) => t.name === dataset) && !TABLES.some((t) => t.name === dataset)) setDataset("Sales");
        }}
        onInsert={(code) => {
          save(code);
          setOut(null);
          const m = code.match(/^# dataset = (\w+)/);
          if (m) setDataset(m[1]);
          if (lang === "dax") setRows("");
        }}
        onUseAsDataset={setDataset}
      />
      <DataPreview tables={["Sales", "Product", "Customer", "Date", "Targets", "RawOrders"]} rows={10} />
    </div>
  );
}
