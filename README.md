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

Everything uses the same bike-shop star schema (Sales, Product, Customer, Date,
plus Targets and a deliberately messy RawOrders table).

## Features

- 84 lessons across 35 units: concept cards with analogies, multiple choice,
  fill-in-the-blank, arrange-the-code, matching, and graded coding challenges
- Coding challenges are graded by running your code and a reference solution
  and comparing results, with hints, a target-result preview and "show solution"
- XP, daily goal, streaks with freezes, hearts (optional), achievements,
  activity heatmap; missed exercises come back at the end of a lesson
- Practice: mixed review, fix past mistakes, hands-on drills, per language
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
