"use client";
import { useState, useSyncExternalStore } from "react";
import { TABLES } from "@/lib/data/model";

const WORKBOOK = "pedal-and-co.xlsx";
const noop = () => () => {};

function useOrigin() {
  return useSyncExternalStore(noop, () => window.location.origin, () => "https://pbi-quest.vercel.app");
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked: the text is still visible to select */
        }
      }}
      className="shrink-0 rounded-md border border-line px-2.5 py-1 text-xs font-semibold hover:border-line-strong"
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function DatasetDownloads() {
  const origin = useOrigin();
  const workbookUrl = `${origin}/data/${WORKBOOK}`;
  const script = `let
    // Every Pedal & Co table, straight from PBI Quest
    Source = Excel.Workbook(Web.Contents("${workbookUrl}"), true, true),
    Tables = Table.SelectRows(Source, each [Kind] = "Sheet" and [Name] <> "About")
in
    Tables`;
  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" aria-labelledby="downloads-h">
      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-5" style={{ boxShadow: "var(--shadow)" }}>
        <div>
          <h2 id="downloads-h" className="text-xl font-bold">
            Practise in Power BI Desktop
          </h2>
          <p className="text-sm text-muted">The same 14 tables the lessons use, ready to load into your own report.</p>
        </div>
        <a href={`/data/${WORKBOOK}`} download className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-xl bg-ink px-4 py-3 font-semibold text-surface">
          <span>Download the Excel workbook</span>
          <span className="text-sm font-normal opacity-80">.xlsx · one sheet per table</span>
        </a>
        <a href="/data/monthly-report.xlsx" download className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-xl border border-line-strong px-4 py-3 font-semibold">
          <span>Download the messy monthly report</span>
          <span className="text-sm font-normal text-muted">.xlsx · titles, totals, text numbers: for the Python + Excel lessons</span>
        </a>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
          <li>
            In Power BI Desktop choose <strong>Get data → Excel workbook</strong> and pick the file — or <strong>Get data → Web</strong> and paste the link below.
          </li>
          <li>Tick every sheet except About, then <strong>Load</strong>. Dates and numbers arrive typed.</li>
          <li>
            In <strong>Model view</strong>, draw the relationships shown in the diagrams on this page (the About sheet lists them too). Mark Date as a date table.
          </li>
        </ol>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-sunk px-3 py-2">
          <code className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{workbookUrl}</code>
          <CopyButton text={workbookUrl} label="Copy link" />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
        <div>
          <h3 className="font-bold">Or one table at a time (CSV)</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TABLES.map((t) => (
              <a key={t.name} href={`/data/${t.name}.csv`} download className="rounded-md border border-line px-2.5 py-1 text-sm hover:border-line-strong">
                {t.name}.csv
              </a>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h3 className="font-bold">Or connect with a blank query</h3>
            <CopyButton text={script} />
          </div>
          <p className="mb-2 text-sm text-muted">Home → New source → Blank query → Advanced editor, paste, then expand the Data column.</p>
          <pre tabIndex={0} className="overflow-x-auto rounded-lg border border-line px-3 py-2.5 font-mono text-[12.5px] leading-relaxed" style={{ background: "var(--code-bg)" }}>
            {script}
          </pre>
        </div>
      </div>
    </section>
  );
}
