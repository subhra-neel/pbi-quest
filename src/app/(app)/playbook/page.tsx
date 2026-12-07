"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Analogy } from "@/components/exercises";

/**
 * From a business question to a slide: the steps a working analyst follows,
 * with checklists you can tick (kept in this browser) and an insight builder.
 */

interface Step {
  id: string;
  title: string;
  intro: string;
  analogy?: string;
  checks: string[];
  links?: { href: string; text: string }[];
}

const STEPS: Step[] = [
  {
    id: "question",
    title: "Pin down the question",
    intro: "Most wasted analysis answers a question nobody asked. Agree the decision first, then the number that informs it.",
    analogy: "A taxi driver asks where you're going before starting the meter. \"Somewhere nice\" isn't an address.",
    checks: [
      "I can say who will use this and what decision it supports.",
      "Each metric has a written definition (e.g. revenue = quantity × price × (1 − discount), excluding returns).",
      "The time period, the comparison (last year, target, budget) and the level of detail are agreed.",
      "I know what answer would change the decision, and what wouldn't.",
    ],
  },
  {
    id: "data",
    title: "Get the data and check it",
    intro: "Before any chart, look at the raw table. Wrong types, blanks, duplicates and odd dates cause most real-world mistakes.",
    checks: [
      "Column types are right (numbers are numbers, dates are dates).",
      "I know how many blanks each important column has, and why.",
      "There are no duplicate rows on the key (order ID, invoice number).",
      "The date range covers the whole period, with no missing months.",
      "Row count and a headline total match the source system or a known report.",
    ],
    links: [
      { href: "/playground", text: "Load a CSV or Excel file and see its column profile in the Playground" },
      { href: "/errors/m", text: "Power Query errors you'll meet while cleaning" },
    ],
  },
  {
    id: "shape",
    title: "Shape, model, measure",
    intro: "Clean once, close to the source; build a star schema; put the logic in measures.",
    checks: [
      "Cleaning steps live in Power Query (or the database view), not in many DAX workarounds.",
      "Facts (events) and dimensions (who, what, when) are separate tables with one-to-many relationships.",
      "There's a proper date table, marked as a date table and related to every fact table.",
      "Every number on the report comes from a named measure with a format string.",
    ],
  },
  {
    id: "analyse",
    title: "Analyse: compare, break down, explain",
    intro: "A number on its own means nothing. Compare it with something, break it down to find where the change comes from, then check whether it's real.",
    analogy: "A doctor reading a temperature: 38° only matters next to 37°, and you'd still ask how it was taken before prescribing anything.",
    checks: [
      "Every headline number has a comparison: last year, target, budget or average.",
      "I've broken the change down by the main dimensions (product, region, channel) to see where it comes from.",
      "I've separated one-offs (a big order, a duplicate bill) from trends.",
      "I've looked at the outliers and know whether they're errors or real.",
    ],
  },
  {
    id: "sanity",
    title: "Sanity-check before you show anyone",
    intro: "One wrong number costs the trust in every other number on the page.",
    checks: [
      "Totals reconcile with the source, and the parts add up to the whole.",
      "Filters match what the titles say (year, region, product).",
      "Percentages say what they're a percentage of, and the units (₹, $, thousands) are clear.",
      "I've spot-checked a few rows by hand against the raw data.",
      "Someone else has looked at it, or I've slept on it.",
    ],
  },
  {
    id: "insight",
    title: "Write the insight",
    intro: "Write the message as a sentence before you build the slide: what happened, why it matters, what to do. The builder below turns it into an action title.",
    checks: ["The finding has a number in it.", "It says why it matters to this audience.", "It ends with a decision or a next step someone can own."],
  },
  {
    id: "visual",
    title: "Choose the visual",
    intro: "Pick the chart from the question, not from what looks impressive.",
    checks: [
      "Change over time → line chart. Ranking → sorted bar chart. Relationship → scatter. Single KPI → card with its comparison.",
      "Part of a whole with more than 3 parts → sorted bar or 100% bar, not a pie.",
      "Bars start at zero; to zoom in on small changes use a line or dot chart.",
      "One colour for everything, plus one highlight colour for the thing that matters.",
    ],
  },
  {
    id: "slide",
    title: "Build the page or slide",
    intro: "Every element supports the one message in the title. Remove anything that doesn't.",
    analogy: "Packing for a flight with only hand luggage: everything has to earn its place.",
    checks: [
      "The title is the action title from your insight sentence.",
      "One message per slide or report page.",
      "Bars are labelled directly; gridlines, borders and legends are removed where labels do the job.",
      "Source and date are in a small footnote.",
      "Text is large enough to read from the back of the room (or on a phone).",
    ],
  },
  {
    id: "share",
    title: "Before you share",
    intro: "Check it the way your audience will open it.",
    checks: [
      "Slicers and filters are reset to the default view people should see first.",
      "Titles and captions are dynamic where slicers change the numbers.",
      "Colours have enough contrast and meaning isn't carried by colour alone (arrows, labels).",
      "Scheduled refresh works and the data date is shown.",
      "Row-level security (if any) is tested with a user who shouldn't see everything.",
    ],
  },
];

const KEY = "pbi-quest:playbook";

function loadTicks(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export default function Playbook() {
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [what, setWhat] = useState("");
  const [soWhat, setSoWhat] = useState("");
  const [nowWhat, setNowWhat] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setTicks(loadTicks()));
  }, []);

  const toggle = (k: string) => {
    const next = { ...ticks, [k]: !ticks[k] };
    setTicks(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };
  const reset = () => {
    setTicks({});
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  };

  const total = STEPS.reduce((n, s) => n + s.checks.length, 0);
  const done = Object.values(ticks).filter(Boolean).length;
  const clean = (s: string) => s.trim().replace(/[.\s]+$/, "");
  const title = [clean(what), clean(nowWhat)].filter(Boolean).join("; ");
  const sentence = [clean(what), clean(soWhat), clean(nowWhat)].filter(Boolean).map((s) => s.charAt(0).toUpperCase() + s.slice(1) + ".").join(" ");

  return (
    <div className="flex max-w-[860px] flex-col gap-8">
      <header>
        <h1 className="text-[2.1rem] font-bold">Analyst&rsquo;s playbook</h1>
        <p className="max-w-[64ch] text-muted">
          The steps from a business question to a slide someone can act on. Use it on real work: tick the checks as you go (they&rsquo;re kept in this browser) and use the insight builder to write your slide titles.
        </p>
        <p className="mt-2 text-sm">
          <span className="font-semibold tabular-nums">
            {done} of {total}
          </span>{" "}
          <span className="text-muted">checks ticked.</span>{" "}
          {done > 0 && (
            <button type="button" onClick={reset} className="text-muted underline underline-offset-2 hover:text-ink">
              Start a new analysis (clear ticks)
            </button>
          )}
        </p>
      </header>

      <ol className="flex flex-col gap-6">
        {STEPS.map((s, i) => {
          const n = s.checks.filter((_, j) => ticks[`${s.id}-${j}`]).length;
          return (
            <li key={s.id} id={s.id} className="flex scroll-mt-24 flex-col gap-3 rounded-xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {i + 1}. {s.title}
                </h2>
                <span className={`text-sm tabular-nums ${n === s.checks.length ? "font-semibold text-good" : "text-muted"}`}>
                  {n}/{s.checks.length}
                </span>
              </div>
              <p className="max-w-[68ch] text-[15.5px] leading-relaxed">{s.intro}</p>
              {s.analogy && <Analogy text={s.analogy} />}
              <ul className="flex flex-col gap-1.5">
                {s.checks.map((c, j) => {
                  const k = `${s.id}-${j}`;
                  return (
                    <li key={k}>
                      <label className="flex cursor-pointer items-start gap-2.5 text-[15px]">
                        <input type="checkbox" checked={!!ticks[k]} onChange={() => toggle(k)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--ink)]" />
                        <span className={ticks[k] ? "text-muted line-through" : ""}>{c}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {s.id === "insight" && (
                <div className="mt-1 flex flex-col gap-3 rounded-lg border border-line bg-sunk p-4">
                  <div className="text-sm font-semibold">Insight builder</div>
                  {[
                    ["What happened (with the number)", what, setWhat, "Online sales grew 18% in 2024"],
                    ["So what (why it matters)", soWhat, setSoWhat, "online is now our biggest channel"],
                    ["Now what (the decision or next step)", nowWhat, setNowWhat, "move one store role to online fulfilment"],
                  ].map(([label, value, set, ph]) => (
                    <label key={label as string} className="flex flex-col gap-1 text-sm font-medium">
                      {label as string}
                      <input
                        value={value as string}
                        onChange={(e) => (set as (v: string) => void)(e.target.value)}
                        placeholder={`e.g. ${ph as string}`}
                        className="rounded-md border border-line-strong bg-surface px-3 py-2 text-[15px] font-normal"
                      />
                    </label>
                  ))}
                  {(what || nowWhat) && (
                    <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
                      <div>
                        <div className="text-xs font-semibold text-muted">Slide title</div>
                        <div className="text-[17px] font-bold">{title}</div>
                      </div>
                      {sentence && (
                        <div>
                          <div className="text-xs font-semibold text-muted">Speaker notes / summary</div>
                          <div className="text-[15px]">{sentence}</div>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(`${title}\n\n${sentence}`);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1500);
                          } catch {
                            /* clipboard blocked */
                          }
                        }}
                        className="self-start rounded-md border border-line px-2.5 py-1 text-sm font-medium hover:border-line-strong"
                      >
                        <span aria-live="polite">{copied ? "Copied" : "Copy title and summary"}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              {s.links && (
                <ul className="flex flex-col gap-1 text-sm">
                  {s.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="underline underline-offset-2">
                        {l.text}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-lg font-bold">Practise it</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-[15px]">
          <li>
            <Link href="/learn/dax" className="underline underline-offset-2">
              DAX unit 17, Presentation-ready measures
            </Link>
            : dynamic titles, variance labels, Top N and insight sentences.
          </li>
          <li>
            <Link href="/projects" className="underline underline-offset-2">
              Projects
            </Link>
            : three business cases from question to Power BI Desktop.
          </li>
          <li>
            <Link href="/playground" className="underline underline-offset-2">
              Playground
            </Link>
            : load your own file, analyse it, then copy the table or chart straight into Excel or PowerPoint.
          </li>
        </ul>
      </section>
    </div>
  );
}
