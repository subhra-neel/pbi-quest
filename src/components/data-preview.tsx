"use client";
import { useState } from "react";
import { TABLES } from "@/lib/data/model";
import { MatrixTable } from "./result-view";
import { IconTable } from "./icons";

export function DataPreview({ tables, rows = 8, defaultOpen = false }: { tables: string[]; rows?: number; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [active, setActive] = useState(tables[0]);
  const t = TABLES.find((x) => x.name === active) ?? TABLES[0];
  return (
    <section className="rounded-xl border border-line bg-surface">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold">
        <IconTable size={18} className="text-muted" />
        Peek at the data
        <span className="font-normal text-muted">({tables.join(", ")})</span>
        <span className="ml-auto text-muted">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div className="border-t border-line px-4 pb-4 pt-3">
          {tables.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-1.5" role="tablist">
              {tables.map((name) => (
                <button key={name} role="tab" aria-selected={name === active} type="button" onClick={() => setActive(name)} className={`rounded-md px-2.5 py-1 text-sm font-medium ${name === active ? "bg-ink text-surface" : "bg-sunk text-muted hover:text-ink"}`}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <p className="mb-2 text-sm text-muted">
            {t.description} {t.rows.length} rows. Columns: {t.columns.map((c) => `${c.name} (${c.type})`).join(", ")}.
          </p>
          <MatrixTable table={{ columns: t.columns.map((c) => c.name), rows: t.rows.slice(0, rows).map((r) => t.columns.map((c) => r[c.name] ?? null)) }} caption={`${t.name} preview`} />
        </div>
      )}
    </section>
  );
}
