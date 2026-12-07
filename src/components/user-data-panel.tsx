"use client";
import { useEffect, useRef, useState } from "react";
import type { SourceTable } from "@/lib/data/model";
import { setUserTables } from "@/lib/data/model";
import type { Lang } from "@/lib/engines/types";
import { loadSaved, profileTable, readFile, saveAll, starterCode, tableNameFrom } from "@/lib/user-data";
import { MatrixTable, TableActions } from "./result-view";
import { IconTable } from "./icons";

/**
 * "Your data": load CSV/Excel files, see a profile of each column, and start
 * analysing with starter code in the current language. Tables stay in this
 * browser (IndexedDB) and every engine can query them by name.
 */
export function UserDataPanel({ lang, onInsert, onUseAsDataset, onChange }: { lang: Lang; onInsert: (code: string) => void; onUseAsDataset: (name: string) => void; onChange?: (tables: SourceTable[]) => void }) {
  const [tables, setTables] = useState<SourceTable[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState<"profile" | "preview">("profile");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<{ kind: "ok" | "error"; text: string }[]>([]);
  const [dragging, setDragging] = useState(false);
  const [renaming, setRenaming] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  });

  const apply = (next: SourceTable[], persist = true) => {
    setTables(next);
    setUserTables(next);
    changeRef.current?.(next);
    if (persist)
      saveAll(next).then((ok) => {
        if (!ok) setMessages((m) => [...m, { kind: "error", text: "Couldn't save the data in this browser (private window or storage full). It works until you close the tab." }]);
      });
  };

  useEffect(() => {
    loadSaved().then((saved) => {
      if (!saved.length) return;
      setTables(saved);
      setUserTables(saved);
      changeRef.current?.(saved);
      setActive(saved[0].name);
    });
  }, []);

  const addFiles = async (files: FileList | File[]) => {
    setBusy(true);
    const msgs: typeof messages = [];
    let next = [...tables];
    for (const f of Array.from(files)) {
      try {
        const loaded = await readFile(
          f,
          next.map((t) => t.name),
        );
        next = [...next, ...loaded.map((l) => l.table)];
        for (const l of loaded) {
          msgs.push({ kind: "ok", text: `Loaded ${l.table.name}: ${l.table.rows.length.toLocaleString("en-US")} rows, ${l.table.columns.length} columns.${l.notes.length ? " " + l.notes.join(" ") : ""}` });
        }
        if (loaded[0]) setActive(loaded[0].table.name);
      } catch (e) {
        msgs.push({ kind: "error", text: (e as Error).message });
      }
    }
    apply(next);
    setMessages(msgs);
    setBusy(false);
  };

  const remove = (name: string) => {
    const next = tables.filter((t) => t.name !== name);
    apply(next);
    if (active === name) setActive(next[0]?.name ?? null);
  };

  const rename = (from: string, raw: string) => {
    const name = tableNameFrom(raw, tables.filter((t) => t.name !== from).map((t) => t.name));
    if (name === from) return;
    apply(tables.map((t) => (t.name === from ? { ...t, name } : t)));
    setActive(name);
  };

  const t = tables.find((x) => x.name === active) ?? null;

  return (
    <section className="rounded-xl border border-line bg-surface" aria-labelledby="your-data-h">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <IconTable size={18} className="text-muted" />
        <h2 id="your-data-h" className="text-[15px] font-semibold">
          Your data
        </h2>
        <span className="text-sm text-muted">CSV or Excel. It stays in this browser; nothing is uploaded.</span>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
          }}
          className={`flex flex-wrap items-center gap-3 rounded-lg border-2 border-dashed px-4 py-3 text-sm ${dragging ? "border-ink bg-sunk" : "border-line-strong"}`}
        >
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-surface disabled:opacity-50">
            {busy ? "Reading…" : "Load a file"}
          </button>
          <span className="text-muted">or drop CSV / TSV / Excel files here. Each Excel sheet becomes a table. Up to 100,000 rows each.</span>
          <input
            ref={input}
            type="file"
            multiple
            accept=".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.xlsb,.ods,text/csv"
            aria-label="Choose CSV or Excel files"
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {messages.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm" aria-live="polite">
            {messages.map((m, i) => (
              <li key={i} className={m.kind === "error" ? "text-bad" : "text-good"}>
                {m.text}
              </li>
            ))}
          </ul>
        )}
        {tables.length > 0 && (
          <>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Your tables">
              {tables.map((x) => (
                <button key={x.name} type="button" role="tab" aria-selected={x.name === active} onClick={() => setActive(x.name)} className={`rounded-md px-2.5 py-1 text-sm font-medium ${x.name === active ? "bg-ink text-surface" : "bg-sunk text-muted hover:text-ink"}`}>
                  {x.name}
                </button>
              ))}
            </div>
            {t && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                  <span className="text-muted">
                    {t.description} · {t.rows.length.toLocaleString("en-US")} rows · {t.columns.length} columns
                  </span>
                  <form
                    className="flex items-center gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (renaming.trim()) rename(t.name, renaming.trim());
                      setRenaming("");
                    }}
                  >
                    <label className="sr-only" htmlFor="rename-table">
                      Rename {t.name}
                    </label>
                    <input id="rename-table" value={renaming} onChange={(e) => setRenaming(e.target.value)} placeholder={`Rename ${t.name}`} className="w-40 rounded-md border border-line bg-surface px-2 py-1" />
                    <button type="submit" className="rounded-md border border-line px-2 py-1 font-medium hover:border-line-strong">
                      Rename
                    </button>
                  </form>
                  <button type="button" onClick={() => remove(t.name)} className="ml-auto text-muted underline underline-offset-2 hover:text-bad">
                    Remove
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => onInsert(starterCode(lang, t))} className="rounded-lg border-2 border-ink px-3 py-1.5 text-sm font-semibold">
                    Start analysing {t.name}
                  </button>
                  {(lang === "python" || lang === "r") && (
                    <button type="button" onClick={() => onUseAsDataset(t.name)} className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium hover:border-line-strong">
                      Use as dataset
                    </button>
                  )}
                </div>
                <p className="text-sm text-muted">
                  Refer to it as <code className="rounded bg-sunk px-1">{lang === "dax" ? `${t.name}[Column]` : lang === "m" ? `Source = ${t.name}` : lang === "sql" ? `FROM ${t.name}` : lang === "python" ? `${t.name} (a DataFrame)` : `${t.name} (a data frame)`}</code>
                  {lang === "dax" ? ". It has no relationships to the practice tables, so analyse it on its own." : "."}
                </p>
                <div className="flex gap-1.5" role="tablist" aria-label="View">
                  {(["profile", "preview"] as const).map((v) => (
                    <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`rounded-md px-2.5 py-1 text-sm font-medium ${view === v ? "bg-sunk text-ink" : "text-muted hover:text-ink"}`}>
                      {v === "profile" ? "Column profile" : "First 20 rows"}
                    </button>
                  ))}
                </div>
                {view === "profile" ? (
                  <>
                    <p className="text-sm text-muted">Check this before analysing: wrong types, blanks and odd values are where most real-data mistakes start.</p>
                    <MatrixTable table={profileTable(t)} caption={`Column profile of ${t.name}`} />
                    <TableActions table={profileTable(t)} name={`${t.name}-profile`} />
                  </>
                ) : (
                  <MatrixTable table={{ columns: t.columns.map((c) => c.name), rows: t.rows.slice(0, 20).map((r) => t.columns.map((c) => r[c.name] ?? null)) }} caption={`${t.name} preview`} />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
