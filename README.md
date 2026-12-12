# PBI Quest

A Duolingo-style, hands-on trainer for the five languages of Power BI:
**DAX, Power Query M, SQL, Python and R**.

Every idea comes with an everyday analogy, and every lesson ends with code you
run against a real model — in the browser, with no installs:

| Language | How it runs |
| --- | --- |
| DAX | A teaching DAX engine written for this app: filter context, row context, context transition, CALCULATE / KEEPFILTERS, the ALL family, iterators, variables, table functions and time intelligence. Measures are shown in a Power BI-style matrix with a Total row. |
| Power Query M | A teaching M interpreter: let/in, each/_, records, lists, tables, try/otherwise and ~200 library functions (Table.*, List.*, Text.*, Date.*…). |
| SQL | SQLite compiled to WebAssembly, with T-SQL habits supported (TOP, YEAR(), DATEDIFF(day, …), ISNULL, LEN…). |
| Python | pandas + matplotlib in Pyodide, in a Web Worker. Your data arrives as `dataset`, like a Run Python script step. |
| R | webR (base R). Your data arrives as `dataset`, like a Run R script step. |

Everything uses one dataset, **Pedal & Co** — two years of a fast-growing bike
shop. The sales model (Sales, Product, Customer, Date, plus Targets and a messy
RawOrders table) sits alongside a planning & finance model generated from the
same sales so every number reconciles:

| Table | Grain |
| --- | --- |
| Inventory | month-end stock snapshot per product (opening + received − sold = closing) |
| PurchaseOrders | every supplier order, incl. late deliveries and expedited rush orders |
| Forecast | 2024 demand forecast per product per month |
| Expenses / Budget / Account | expense transactions, monthly budget per account, chart of accounts |
| Invoices | one invoice per order line; card or Net 30 corporate terms |
| CashTransactions | the bank ledger, classified Operating / Investing / Financing |

The data has real stories to find (stock-outs after growth, dead stock, a late
supplier, forecast bias, a blown marketing budget, a duplicate bill, a slow
payer, and a cash squeeze in a profitable year). The **Dataset** page shows the
models, a catalogue of business metrics linked to lessons, and downloads —
an Excel workbook and per-table CSVs (`/data/pedal-and-co.xlsx`,
`/data/<Table>.csv`) for practising in Power BI Desktop.

## Features

- 154 lessons across 56 units — including business-metrics units in every
  course (inventory turnover, days of cover, supplier on-time %, forecast
  WAPE, budget variance, profit ladder, AR aging, DSO, cash balance, cash
  conversion cycle) — with concept cards and analogies, multiple choice,
  fill-in-the-blank, arrange-the-code, matching, and graded coding challenges
- Flashcards (`/revise`, `src/lib/flashcards.ts`): every concept card from a
  finished lesson becomes a flip card (idea → explanation, analogy, example).
  "Knew it" moves it up a Leitner box (back in 3, 7, 16, 35 days), "Shaky"
  sends it back to tomorrow and once more to the end of the round. Ratings live
  in `progress.cards` and merge per card on sync. `/revise?lang=dax` for one
  course, `/revise?lesson=<id>` for a one-lesson recap (the Recap button on
  finished lessons and the "What you learned" list at the end of a lesson)
- Search anything with Ctrl/⌘ + K or `/` (`src/lib/search.ts`,
  `src/components/command-palette.tsx`): lessons, concepts (opens the handbook
  at that card), error messages, projects and pages
- In a lesson: a Notes drawer (button or N) re-shows the lesson's concept cards
  reached so far; Python/R/SQL engines start loading when the lesson opens; a
  "Leave this lesson?" check once you've started. The path scrolls to your
  current lesson and folds finished units
- Coding challenges are graded by running your code and a reference solution
  and comparing results, with hints, a target-result preview and "show solution"
- "Crisp, clean visuals" units for Python (matplotlib) and R (base graphics):
  declutter, sort, grey-plus-accent colour, direct labels, number formats,
  reference lines, annotations and small multiples. Chart exercises are graded
  by inspecting the finished chart (`chartCheck` in a lesson's check spec).
  R also has a ggplot2 unit; ggplot2 is installed into webR the first time it's needed
- `/selftest` runs every exercise's reference answer (must pass) and starter
  (must fail) through the real in-browser engines. Problems found there, and
  lesson-side failures during normal use (reference fails, chart checker
  crashes, engine or package won't load), are written to the Supabase table
  `pbi_lesson_issues` (insert-only for the app; read it in the dashboard)
- Advanced units: DAX data modeling (star schema, filter direction, CROSSFILTER,
  role-playing dates) and advanced patterns (ISINSCOPE, new vs returning
  customers, Pareto/ABC, OFFSET/WINDOW/INDEX with PARTITIONBY, debugging drills,
  calculation groups, field parameters, RLS, performance); advanced Power Query
  (error cells, try/otherwise, List.Accumulate/Generate, dynamic columns,
  combine-files, folding, parameters); advanced SQL (window frames, NTILE, date
  spines, purchase gaps, pivots, latest-per-group); complex SQL filtering and
  query chains (AND/OR precedence, IN/BETWEEN/LIKE, NULL traps, EXISTS and NOT
  EXISTS, correlated subqueries, the LEFT JOIN ON-vs-WHERE trap, multi-step CTE
  pipelines, temp tables and chained views); predictive analytics in
  Python and R (trend forecasts with a hold-out test, regression R², z-score
  anomalies, RFM segments)
- Checkpoint exams (`/exam/<lang>`): 20-minute timed test drawn only from the
  lessons you've finished (opens after 3), quiz questions spread across those
  units plus coding challenges, marked at the end with a per-unit breakdown,
  missed questions with explanations and links back to the lessons; best scores
  are saved with progress
- Daily test (Home and Practice): the same 6 questions all day, from finished
  lessons only, mixing lessons due for review, a past mistake and a hands-on
  challenge; the score is saved (`src/lib/scope.ts`)
- Specific feedback on wrong answers (`src/lib/engines/feedback.ts`): which
  column is misnamed, which rows are missing, extra or duplicated, the expected
  value vs yours with the % difference, sort order, rounding, ×100 and sign
  slips, text case/spacing, the Total row, and the usual causes per language.
  Engine errors get a plain-language fix with "did you mean" suggestions for
  columns, tables and functions
- Your own data (Playground → Your data, `src/lib/user-data.ts`): load CSV, TSV
  or Excel files (each sheet a table, up to 100,000 rows); types are detected
  (numbers with thousands separators, day/month or month/day dates, true/false);
  a column profile shows types, blanks, distinct values, min/max/average and the
  most common value; "Start analysing" writes starter code in the current
  language. Tables are kept in this browser (IndexedDB), never uploaded, and
  every engine (DAX, M, SQL, Python, R) can query them by name
- Export: every result table can be copied (pastes as a real table into Excel,
  PowerPoint or Word) or downloaded as CSV; charts can be copied or downloaded
  as PNG
- DAX unit 17, Presentation-ready measures: FORMAT for captions, dynamic titles,
  variance labels with arrows, colour measures for conditional formatting,
  Top N share and Top 3 / Others, insight sentences, action titles and chart choice
- Analyst's playbook (`/playbook`): nine steps from a business question to a
  slide, with checklists kept in the browser and an insight builder that writes
  the action title and summary
- Python + Excel: unit "Python with Excel files" (pandas read_excel / to_excel /
  ExcelWriter, messy report sheets, openpyxl formatting, formulas and native
  charts, an automated monthly report) and unit "Python in Excel (=PY)"
  (xl() references, last-line results, calculation order, output types and
  spills, analysis and charts in a cell, #PYTHON!/#BUSY!/#SPILL! and limits).
  The worker loads openpyxl on demand, places `pedal-and-co.xlsx` and
  `monthly-report.xlsx` in Python's file system, provides an `xl()` stand-in,
  and runs `pyExcel` exercises like a PY cell (the last line is the result)
- Error glossary per course (`/errors/<lang>`, `src/content/errors.ts`): 12–14
  standard errors each, with the message as Power BI or the tool shows it, why
  it happens (with an analogy), how to fix it, and a broken vs fixed example;
  searchable. When the app shows a matching error, it links straight to the entry
- The function helper (signature tooltip) is compact by default like Excel's:
  the arrow shows or hides the details (remembered), × or Esc closes it for
  that call, and it hides while the autocomplete list is open
- A correct answer written differently from the reference offers "Compare with
  the model answer", to learn another way to write it
- Accessibility: colours meet WCAG AA in light and dark mode (text on coloured
  fills uses `--on-accent`), scrollable tables are keyboard-focusable; checked
  with axe-core on every page
- A crash shows a friendly error screen (progress is safe) and is reported to
  `pbi_lesson_issues` as `app-crash`
- Revealing the solution ("Show solution", offered after 2 fails or all hints)
  earns no XP and no solved-code credit and is recorded in Fix mistakes and the
  spaced review, but a pass still counts as a pass, so the learner moves on
- A missed exercise returns once at the end of the lesson and never more than
  once, so a lesson always ends (`src/lib/session-queue.ts`)
- Hint ladder for every hands-on exercise (`src/lib/hints.ts`): the lesson's
  hints, then the functions and keywords you'll need (from the function
  reference), the solution's first new line, then a compare-with-target step
- Visual calculations (RUNNINGSUM, MOVINGAVERAGE, PREVIOUS/NEXT, FIRST/LAST,
  COLLAPSE/COLLAPSEALL with resets) graded on the visual's own matrix
  (`src/lib/engines/dax/visual.ts`, check mode `visual`), and a DAX query view
  unit (test-then-commit workflow, debugging measures, column statistics,
  duplicate checks, INFO.VIEW.RELATIONSHIPS)
- IntelliSense-style editor help in every language (`src/lib/function-docs/`,
  `src/components/editor-help.ts`): autocomplete shows each function's syntax,
  description and arguments; inside a call, a signature tooltip highlights the
  current argument and explains it. Tests check every DAX and M function the
  engines support is documented
- Capstone projects (`/projects`): profitability prediction dashboard, inventory
  health review, budget & cash runway review. Graded steps switch languages
  (Power Query → DAX → SQL → Python/R), then a Power BI Desktop lab checklist
  with target numbers that tests confirm against the DAX engine
- Spaced review: finished lessons come back as "due for review" after 2, 7, 21
  and 60 days; reviewing pushes them to the next interval
- XP, daily goal, streaks with freezes, hearts (optional), achievements,
  activity heatmap; missed exercises come back at the end of a lesson
- Practice: mixed review, fix past mistakes (from finished lessons), hands-on drills, per language
- Playground for free coding in all five languages, data-model diagram,
  and a handbook of every concept per language
- Works fully offline from the server: progress lives in the browser and syncs
  to Supabase when you sign in

## Stack

Next.js (App Router, TypeScript) · Tailwind CSS · CodeMirror · Supabase (auth +
one `pbi_progress` table with row-level security) · Vercel.

## Develop

```bash
npm install
cp .env.example .env.local   # optional: enables sign-in and sync
npm run dev                  # http://localhost:3000

npm run typecheck
npm run lint
npm test                     # engines + every exercise in the curriculum
npm run build
```

`npm test` runs every coding challenge's reference solution through its engine,
checks it grades itself correct, and checks the starter code does **not** pass.
The Python suite needs local `python3` with pandas and matplotlib; the R suite
runs when webR is installed at the path in `tests/r.test.ts` (skipped otherwise).

## Layout

```
src/content/          the curriculum, one file per language
src/lib/engines/      dax/, m/, sql/, Python worker glue, R scripts, grading
src/lib/data/model.ts the shared practice dataset (fixed seed)
src/lib/data/planning.ts inventory, purchasing, forecast, finance and cash generator
src/lib/data/export.ts CSV and .xlsx builders for the downloads (src/app/data/)
src/content/metrics.ts business-metrics catalogue and data stories
src/lib/store.ts      progress, XP, streaks, hearts, achievements
src/lib/sync.tsx      Supabase sign-in and progress sync
src/components/       lesson player, exercises, path, editor, result matrix
public/workers/       Pyodide worker
public/vendor/        sql.js WebAssembly build
supabase/migrations/  database schema
docs/SETUP.md         deployment notes
```

## Adding lessons

Lessons are TypeScript in `src/content/<lang>.ts` using small helpers
(`concept`, `mcq`, `fill`, `arrange`, `match`, `code`). Add one, run `npm test`,
and the suite tells you if a reference solution doesn't run or a starter
already passes.
