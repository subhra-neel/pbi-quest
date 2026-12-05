import Link from "next/link";
import type { Metadata } from "next";
import { TABLES } from "@/lib/data/model";
import { DATA_STORIES, METRIC_GROUPS } from "@/content/metrics";
import { findLesson } from "@/content";
import { DataPreview } from "@/components/data-preview";
import { DatasetDownloads } from "@/components/dataset-downloads";
import { ModelDiagram, PLANNING_LAYOUT, SALES_LAYOUT } from "@/components/model-diagram";
import { LangMark } from "@/components/lang-mark";
import type { Lang } from "@/lib/engines/types";

export const metadata: Metadata = {
  title: "Dataset",
  description: "The Pedal & Co bike-shop dataset: sales, inventory, purchasing, forecast, expenses, budget, invoices and cash — with downloads for Power BI Desktop.",
};

function LessonChip({ id }: { id: string }) {
  const hit = findLesson(id);
  if (!hit) return null;
  return (
    <Link href={`/lesson/${id}`} className="inline-flex items-center gap-1.5 rounded-md border border-line px-1.5 py-0.5 text-xs hover:border-line-strong" title={`${hit.course.name}: ${hit.lesson.title}`}>
      <LangMark lang={hit.course.lang as Lang} size={16} />
      {hit.lesson.title}
    </Link>
  );
}

export default function DatasetPage() {
  const sales = TABLES.filter((t) => t.area === "sales");
  const planning = TABLES.filter((t) => t.area === "planning");
  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="text-[2.1rem] font-bold">The Pedal &amp; Co dataset</h1>
        <p className="max-w-[70ch] text-muted">
          Two years (2023–2024) of a small bike shop that grows fast — and nearly runs out of cash doing it. Sales, stock, supplier orders, the demand forecast, expenses, budgets, customer invoices and the bank ledger all come from one simulation, so every number reconciles:
          stock received matches purchase orders, invoices match sales, and the bank ledger matches invoices, purchase orders and expenses.
        </p>
      </header>

      <DatasetDownloads />

      <section aria-labelledby="stories-h">
        <h2 id="stories-h" className="mb-1 text-xl font-bold">
          What&rsquo;s hiding in the data
        </h2>
        <p className="mb-4 max-w-[70ch] text-sm text-muted">Real business questions with a clear answer in the numbers. Try to find each one yourself before you open it.</p>
        <div className="grid gap-2 md:grid-cols-2">
          {DATA_STORIES.map((s) => (
            <details key={s.question} className="group rounded-xl border border-line bg-surface px-4 py-3 open:border-line-strong">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">
                <span className="mr-2 inline-block text-muted transition-transform group-open:rotate-90">›</span>
                {s.question}
              </summary>
              <p className="mt-2 text-sm">{s.answer}</p>
              <div className="mt-2">
                <LessonChip id={s.lesson} />
              </div>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="metrics-h">
        <h2 id="metrics-h" className="mb-1 text-xl font-bold">
          Metrics you can practise
        </h2>
        <p className="mb-4 max-w-[70ch] text-sm text-muted">Each metric links to the lessons that build it, in whichever languages cover it.</p>
        <div className="flex flex-col gap-6">
          {METRIC_GROUPS.map((g) => (
            <div key={g.title}>
              <h3 className="mb-2 font-bold">{g.title}</h3>
              <div className="overflow-x-auto rounded-xl border border-line bg-surface" tabIndex={0}>
                <table className="w-full min-w-[760px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-sunk text-left">
                      <th scope="col" className="w-[17%] border-b border-line-strong px-3 py-2 font-semibold">Metric</th>
                      <th scope="col" className="w-[25%] border-b border-line-strong px-3 py-2 font-semibold">Answers</th>
                      <th scope="col" className="w-[28%] border-b border-line-strong px-3 py-2 font-semibold">How</th>
                      <th scope="col" className="border-b border-line-strong px-3 py-2 font-semibold">Practise in</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.metrics.map((m) => (
                      <tr key={m.name} className="border-b border-line align-top last:border-0">
                        <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                          {m.name}
                        </th>
                        <td className="px-3 py-2.5 text-muted">{m.question}</td>
                        <td className="px-3 py-2.5">
                          <span>{m.formula}</span>
                          <span className="mt-0.5 block text-xs text-muted">{m.tables.join(", ")}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {m.lessons.map((id) => (
                              <LessonChip key={id} id={id} />
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="planning-model-h">
        <h2 id="planning-model-h" className="mb-1 text-xl font-bold">
          Planning &amp; finance model
        </h2>
        <p className="mb-3 max-w-[70ch] text-sm text-muted">
          Facts (dark headers) sit above and below the dimensions they share. Inventory is a <strong>balance</strong> — one snapshot per month-end — so it&rsquo;s read at the last date, not summed. Dashed lines are inactive relationships (paid and received dates) for USERELATIONSHIP.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface p-3" style={{ boxShadow: "var(--shadow)" }} tabIndex={0}>
          <ModelDiagram layout={PLANNING_LAYOUT} width={1010} height={765} label="Diagram of the planning and finance tables and their relationships" />
        </div>
      </section>

      <section aria-labelledby="sales-model-h">
        <h2 id="sales-model-h" className="mb-1 text-xl font-bold">
          Sales model
        </h2>
        <p className="mb-3 max-w-[70ch] text-sm text-muted">
          The model behind the first units of every course. Filters flow from the one side (1) to the many side (✱). Targets (wide, for unpivoting) and RawOrders (messy, for cleaning) stand alone.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface p-3" style={{ boxShadow: "var(--shadow)" }} tabIndex={0}>
          <ModelDiagram layout={SALES_LAYOUT} width={900} height={510} label="Diagram of the sales tables and their relationships" />
        </div>
      </section>

      <section aria-labelledby="tables-h">
        <h2 id="tables-h" className="mb-3 text-xl font-bold">
          Browse the tables
        </h2>
        <div className="flex flex-col gap-3">
          <DataPreview tables={planning.map((t) => t.name)} rows={12} defaultOpen />
          <DataPreview tables={sales.map((t) => t.name)} rows={12} />
        </div>
      </section>
    </div>
  );
}
