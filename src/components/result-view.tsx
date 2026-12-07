"use client";
import { useState } from "react";
import type { Cell, ResultTable, RunOutput } from "@/lib/engines/types";
import { copyImage, copyTable, download, downloadDataUrl, tableToCsv } from "@/lib/export";

export function formatCell(v: Cell): string {
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") {
    if (Number.isInteger(v)) return Math.abs(v) >= 10000 ? v.toLocaleString("en-US") : String(v);
    const abs = Math.abs(v);
    if (abs < 1 && abs > 0) return v.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
    return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  return v;
}

/** A Power BI–style matrix: header band, zebra-free rows, bold total. */
export function MatrixTable({ table, max = 200, caption }: { table: ResultTable; max?: number; caption?: string }) {
  const rows = table.rows.slice(0, max);
  const numeric = table.columns.map((_, i) => rows.length > 0 && rows.every((r) => r[i] === null || typeof r[i] === "number"));
  return (
    <div className="overflow-auto rounded-lg border border-line bg-surface max-h-[360px]" tabIndex={0} role="region" aria-label="Result table">
      <table className="w-full border-collapse text-[13.5px] tabular-nums">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="sticky top-0 z-10">
          <tr className="bg-sunk">
            {table.columns.map((c, i) => (
              <th key={i} scope="col" className={`whitespace-nowrap border-b border-line-strong px-3 py-2 font-semibold ${numeric[i] ? "text-right" : "text-left"}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-line last:border-0">
              {r.map((v, ci) => (
                <td key={ci} className={`whitespace-nowrap px-3 py-1.5 ${numeric[ci] ? "text-right" : "text-left"} ${v === null ? "text-muted" : ""}`}>
                  {v === null ? <span className="opacity-40">(blank)</span> : formatCell(v)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={table.columns.length} className="px-3 py-3 text-muted">
                No rows.
              </td>
            </tr>
          )}
        </tbody>
        {table.totalRow && (
          <tfoot className="sticky bottom-0">
            <tr className="bg-sunk font-bold">
              {table.totalRow.map((v, i) => (
                <td key={i} className={`whitespace-nowrap border-t-2 border-ink px-3 py-2 ${numeric[i] || (i >= table.columns.length - 1 && typeof v === "number") ? "text-right" : "text-left"}`}>
                  {i === 0 ? "Total" : v === "Total" ? "" : formatCell(v)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {table.rows.length > max && <div className="border-t border-line px-3 py-1.5 text-xs text-muted">Showing {max} of {table.rows.length} rows</div>}
    </div>
  );
}

import { FeedbackDetails } from "./feedback-view";

/** Small action buttons that confirm what happened ("Copied") for a moment. */
function ActionButton({ label, done, onClick }: { label: string; done: string; onClick: () => Promise<boolean | void> | boolean | void }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      type="button"
      onClick={async () => {
        const ok = (await onClick()) !== false;
        setState(ok ? "done" : "failed");
        setTimeout(() => setState("idle"), 1800);
      }}
      className="rounded-md border border-line px-2 py-0.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
    >
      <span aria-live="polite">{state === "done" ? done : state === "failed" ? "Couldn't copy here: use Download" : label}</span>
    </button>
  );
}

/** Export bar for a result table: copy for Excel/PowerPoint, download CSV. */
export function TableActions({ table, name = "result" }: { table: ResultTable; name?: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <ActionButton label="Copy table" done="Copied: paste into Excel or PowerPoint" onClick={() => copyTable(table, formatCell)} />
      <ActionButton label="Download CSV" done="Downloaded" onClick={() => download(`${name}.csv`, tableToCsv(table))} />
    </div>
  );
}

export function RunResult({ out, label = "Result" }: { out: RunOutput; label?: string }) {
  if (!out.ok) {
    return (
      <div role="alert" className="rounded-lg border border-bad/40 bg-bad-soft px-4 py-3 text-[14px]">
        <div className="mb-1 font-semibold text-bad">Error</div>
        <pre className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed">{out.error}</pre>
        {out.text && <pre className="mt-2 whitespace-pre-wrap font-mono text-[12.5px] text-muted">{out.text}</pre>}
        {((out.tips && out.tips.length > 0) || out.glossaryHref) && <FeedbackDetails tips={out.tips} glossaryHref={out.glossaryHref} className="mt-2.5" />}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {out.extra?.map((t, i) => <MatrixTable key={i} table={t} caption={`Query ${i + 1}`} />)}
      {out.table && (
        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-xs text-muted">
            <span className="font-medium">{label}</span>
            <span>
              {out.table.rows.length} row{out.table.rows.length === 1 ? "" : "s"}
              {out.ms !== undefined ? ` · ${out.ms} ms` : ""}
            </span>
          </div>
          <MatrixTable table={out.table} caption={label} />
          <div className="mt-1.5">
            <TableActions table={out.table} />
          </div>
        </div>
      )}
      {out.text && (
        <pre tabIndex={0} className="max-h-48 overflow-auto rounded-lg border border-line bg-code-bg px-3 py-2 font-mono text-[12.5px] leading-relaxed" style={{ background: "var(--code-bg)" }}>
          {out.text}
        </pre>
      )}
      {out.image && (
        <figure className="flex flex-col gap-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={out.image} alt="Chart produced by your code" className="max-w-full rounded-lg border border-line bg-white" />
          <div className="flex flex-wrap gap-1.5">
            <ActionButton label="Copy chart" done="Copied: paste onto a slide" onClick={() => copyImage(out.image!)} />
            <ActionButton label="Download PNG" done="Downloaded" onClick={() => downloadDataUrl("chart.png", out.image!)} />
          </div>
        </figure>
      )}
      {!out.table && !out.text && !out.image && <div className="text-sm text-muted">Ran with no output. Assign your answer to result to see it.</div>}
    </div>
  );
}
