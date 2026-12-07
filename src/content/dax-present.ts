/**
 * DAX unit 17: presentation-ready measures. Turning correct numbers into a
 * report people can read: display formatting, dynamic titles, variance with
 * arrows and colour, Top N with the rest, one-line insights, and choosing the
 * right title and chart for a slide.
 */
import { code, concept, fill, lesson, match, mcq, unit } from "./types";
import type { CheckSpec } from "@/lib/engines/types";

type Slicer = { column: string; values: (string | number | boolean)[] };
const Y24: Slicer[] = [{ column: "Date[Year]", values: [2024] }];
const by = (measures: string[], rows: string[], extra: Partial<CheckSpec> & { slicers?: Slicer[]; total?: boolean } = {}): CheckSpec => {
  const { slicers, total, ...rest } = extra;
  return { dax: { mode: "measure", measures, rows, slicers, total }, ...rest };
};

const TS = "Total Sales = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])";
const PY = `${TS}\nSales PY = CALCULATE([Total Sales], SAMEPERIODLASTYEAR('Date'[Date]))\nYoY % = DIVIDE([Total Sales] - [Sales PY], [Sales PY])`;
const RANK = `${TS}\nSales Rank = RANKX(ALL(Product[Product]), [Total Sales])`;

export const daxPresentUnits = [
  unit("Presentation-ready measures", "Make correct numbers readable: display formatting, dynamic titles, variance with arrows and colour, Top N and the rest, and one-line insights for a slide.", [
    // ------------------------------------------------------------------ L1
    lesson("Formatting for display and dynamic titles", [
      concept(
        "Numbers for people, not for maths",
        "A report is read in seconds, so the text around the numbers matters as much as the numbers.\n\n- `FORMAT(value, \"#,0\")` gives **12,345**; `\"0.0%\"` gives **12.3%**; `\"#,0.00\"` keeps two decimals.\n- FORMAT returns **text**. Use it for titles, labels and card captions only. A formatted column sorts alphabetically, can't be summed and can't be charted.\n- For the numbers themselves, set the measure's **format string** (Measure tools → Format) and keep it numeric.\n- A **dynamic title** is a text measure that reacts to slicers. In Desktop: Format → Title → fx → Field value → your title measure.",
        {
          analogy: "A price tag versus the till. The tag (\"₹1,299\") is for shoppers; the till keeps 1299 as a number so it can add it up. FORMAT makes price tags; never put tags into the till.",
          code: 'Sales Label = "Sales: " & FORMAT([Total Sales], "#,0")',
        },
      ),
      code({
        prompt: "Build a card caption **Sales Label** that reads like `Sales: 117,850`: the text \"Sales: \" joined (&) to Total Sales formatted with thousands separators and no decimals.",
        starter: `${TS}\nSales Label = `,
        solution: `${TS}\nSales Label = "Sales: " & FORMAT([Total Sales], "#,0")`,
        check: by(["Sales Label"], [], { mustUse: ["FORMAT"] }),
        hints: ['Join text with &: "Sales: " & …', 'FORMAT([Total Sales], "#,0") adds thousands separators.'],
      }),
      code({
        prompt: "A **dynamic title** for a chart filtered by category: `Sales by product, Bikes` when one category is selected, and `Sales by product, all categories` otherwise. Use SELECTEDVALUE with a fallback. The check shows it per category and on the total row.",
        starter: `Chart Title = "Sales by product, " & `,
        solution: `Chart Title = "Sales by product, " & SELECTEDVALUE(Product[Category], "all categories")`,
        check: by(["Chart Title"], ["Product[Category]"], { total: true, mustUse: ["SELECTEDVALUE"] }),
        hints: ["SELECTEDVALUE(column, fallback) returns the one selected value, or the fallback when there are several (like the total row)."],
        explain: "The total row has every category in context, so it falls back to \"all categories\". That's exactly what a title should say when the slicer is cleared.",
      }),
      code({
        prompt: "Make a KPI caption **Revenue Caption** like `2024 revenue: 94,438 from 281 orders`: the selected year, Total Sales with thousands separators, and the number of order lines (COUNTROWS(Sales)). The check filters the year to 2024.",
        starter: `${TS}\nRevenue Caption = `,
        solution: `${TS}\nRevenue Caption =\n    SELECTEDVALUE('Date'[Year]) & " revenue: " & FORMAT([Total Sales], "#,0")\n        & " from " & FORMAT(COUNTROWS(Sales), "#,0") & " orders"`,
        check: by(["Revenue Caption"], [], { slicers: Y24, mustUse: ["SELECTEDVALUE", "FORMAT", "COUNTROWS"] }),
        hints: ["SELECTEDVALUE('Date'[Year]) gives 2024 here.", 'Chain the pieces with &: year & " revenue: " & FORMAT(…) & " from " & … & " orders"'],
      }),
      mcq(
        "A colleague wraps every measure in FORMAT so the table looks neat. What breaks?",
        ["Nothing, it's best practice", "The values become text: columns sort alphabetically, totals and charts stop working, and exports to Excel are text", "Only the colours", "Slicers stop filtering"],
        1,
        "Keep measures numeric and set their format string instead. Use FORMAT only for text you build: titles, captions and labels.",
      ),
      fill("Show 0.1234 as a percentage with one decimal.", 'FORMAT(0.1234, "___")', ["0.0%"], "The % sign multiplies by 100; the zeros after the point set the decimals: 12.3%.", ["0.0%", "#,0", "0%", "#,0.00"]),
    ]),

    // ------------------------------------------------------------------ L2
    lesson("Variance with arrows and colour", [
      concept(
        "Make the direction obvious",
        "A variance is only useful if the reader sees at a glance whether it's good or bad.\n\n- Show the **direction** with an arrow (▲ ▼) and the **size** with a percentage: `▲ 12.3% vs last year`.\n- Show **blank**, not a misleading 0, when there's nothing to compare with (no last year).\n- Colour with a measure that returns a colour code, e.g. `IF([YoY %] >= 0, \"#17834f\", \"#b8344c\")`. In Desktop: Format → Cell elements (or Values → Font colour) → fx → Format style **Field value** → your colour measure.\n- Never rely on colour alone: about 1 in 12 men can't tell red from green. The arrow carries the meaning; colour adds emphasis.",
        {
          analogy: "A car dashboard: the needle shows the direction, the red zone adds urgency. You'd still read the needle with the colours switched off.",
          code: 'YoY Label =\nIF(\n    ISBLANK([Sales PY]), BLANK(),\n    IF([YoY %] >= 0, "▲ ", "▼ ") & FORMAT(ABS([YoY %]), "0.0%") & " vs last year"\n)',
          tip: "UNICHAR(9650) is ▲ and UNICHAR(9660) is ▼, if your keyboard can't type them.",
        },
      ),
      code({
        prompt: "Sales PY and YoY % are given. Add **YoY Label**: blank when there's no last-year sales; otherwise `▲ ` or `▼ ` (up when YoY % ≥ 0), then the absolute YoY % with one decimal, then ` vs last year`. The check shows 2024 by category.",
        starter: `${PY}\nYoY Label = `,
        solution: `${PY}\nYoY Label =\nIF(\n    ISBLANK([Sales PY]), BLANK(),\n    IF([YoY %] >= 0, "▲ ", "▼ ") & FORMAT(ABS([YoY %]), "0.0%") & " vs last year"\n)`,
        check: by(["YoY Label"], ["Product[Category]"], { slicers: Y24, mustUse: ["FORMAT", "ABS"] }),
        hints: ["Start with IF(ISBLANK([Sales PY]), BLANK(), …).", 'IF([YoY %] >= 0, "▲ ", "▼ ") picks the arrow.', 'ABS removes the minus sign, because the arrow already shows the direction: FORMAT(ABS([YoY %]), "0.0%")'],
      }),
      code({
        prompt: "Add a colour measure **YoY Colour** for conditional formatting: green `#17834f` when YoY % ≥ 0, red `#b8344c` when it's below 0, and blank when there's no last year.",
        starter: `${PY}\nYoY Colour = `,
        solution: `${PY}\nYoY Colour =\nSWITCH(\n    TRUE(),\n    ISBLANK([Sales PY]), BLANK(),\n    [YoY %] >= 0, "#17834f",\n    "#b8344c"\n)`,
        check: by(["YoY Colour"], ["Product[Category]"], { slicers: Y24 }),
        hints: ["SWITCH(TRUE(), condition1, result1, condition2, result2, else) reads top to bottom.", 'The first condition is ISBLANK([Sales PY]) → BLANK(); then [YoY %] >= 0 → "#17834f"; otherwise "#b8344c".'],
        explain: "Use it in Format → Font colour → fx → Field value. Every category grew in 2024, so they're all green here.",
      }),
      mcq(
        "Why put an arrow in the label when the cell is already coloured green or red?",
        ["Arrows look modern", "Colour alone fails for colour-blind readers, in greyscale printouts and in screen readers; the arrow and the word carry the meaning", "Power BI requires it", "It makes the measure faster"],
        1,
        "Encode meaning twice: shape or text first, colour second.",
      ),
    ]),

    // ------------------------------------------------------------------ L3
    lesson("Top N and the rest", [
      concept(
        "Focus on the few that matter",
        "Slides with 20 bars hide the story. Show the top few and summarise the rest.\n\n- **Rank**: `RANKX(ALL(Product[Product]), [Total Sales])`. ALL is needed so each product is ranked against all of them, not against itself.\n- **Share of the top N** in one number: `CALCULATE([Total Sales], TOPN(3, ALL(Product[Product]), [Total Sales]))` divided by total sales.\n- **Top N + Others** as bars: label each product `Top 3` or `Others`, or (in Desktop) use the visual's **Top N filter** and a separate Others measure.",
        {
          analogy: "A league table on the back page: the top three get photos, the rest are a single line. Nobody reads 20 equal-sized photos.",
          code: "Top 3 Share =\nDIVIDE(\n    CALCULATE([Total Sales], TOPN(3, ALL(Product[Product]), [Total Sales])),\n    CALCULATE([Total Sales], ALL(Product[Product]))\n)",
        },
      ),
      code({
        prompt: "Total Sales and Sales Rank are given (2024, by product). Add **Product Group**: `Top 3` when the rank is 3 or better, otherwise `Others`.",
        starter: `${RANK}\nProduct Group = `,
        solution: `${RANK}\nProduct Group = IF([Sales Rank] <= 3, "Top 3", "Others")`,
        check: by(["Sales Rank", "Product Group"], ["Product[Product]"], { slicers: Y24, total: false }),
        hints: ['IF([Sales Rank] <= 3, "Top 3", "Others")'],
      }),
      code({
        prompt: "One number for the headline: **Top 3 Share** = sales of the top 3 products (TOPN over ALL products) ÷ sales of all products. The check shows it for 2024.",
        starter: `${TS}\nTop 3 Share = `,
        solution: `${TS}\nTop 3 Share =\nDIVIDE(\n    CALCULATE([Total Sales], TOPN(3, ALL(Product[Product]), [Total Sales])),\n    CALCULATE([Total Sales], ALL(Product[Product]))\n)`,
        check: by(["Top 3 Share"], [], { slicers: Y24, mustUse: ["TOPN", "DIVIDE"] }),
        hints: ["TOPN(3, ALL(Product[Product]), [Total Sales]) is a table of the 3 best products; use it as a CALCULATE filter.", "Divide by CALCULATE([Total Sales], ALL(Product[Product]))."],
        explain: "The three bikes bring in 73% of 2024 sales, 3 products out of 13. That one-line headline is what a bar chart of 13 products would bury.",
      }),
      mcq(
        "You rank products with RANKX(VALUES(Product[Product]), [Total Sales]) and every row shows 1. Why?",
        ["RANKX needs a sort order", "In each row VALUES returns only that product, so it's ranked against itself; use ALL(Product[Product])", "Total Sales is blank", "RANKX only works in tables"],
        1,
        "The ranking list has to contain every product, so remove the row's filter with ALL (or ALLSELECTED to respect slicers).",
      ),
    ]),

    // ------------------------------------------------------------------ L4
    lesson("Insight sentences", [
      concept(
        "Write the sentence the reader needs",
        "A good report answers the question before the reader asks it. A text measure can write that sentence and keep it up to date with every slicer:\n\n> In 2024, Bikes brought in 73% of sales.\n\nBuild it in steps: the **name** of the winner (TOPN 1, then read its name with MAXX), its **share**, then join the pieces with FORMAT for the numbers. Show it in a card or a text box with a dynamic value.",
        {
          analogy: "The caption under a news photo: one line that tells you what you're looking at, so you don't have to work it out.",
          code: "Best Category = MAXX(TOPN(1, VALUES(Product[Category]), [Total Sales]), Product[Category])",
        },
      ),
      code({
        prompt: "Add **Best Category**: the name of the category with the highest Total Sales in the current filter. Use TOPN(1, …) over VALUES(Product[Category]) and read the name with MAXX. The check shows 2024.",
        starter: `${TS}\nBest Category = `,
        solution: `${TS}\nBest Category = MAXX(TOPN(1, VALUES(Product[Category]), [Total Sales]), Product[Category])`,
        check: by(["Best Category"], [], { slicers: Y24, mustUse: ["TOPN", "MAXX"] }),
        hints: ["TOPN(1, VALUES(Product[Category]), [Total Sales]) is a one-row table.", "MAXX(that table, Product[Category]) reads the name out of it."],
      }),
      code({
        prompt: "Now the sentence. **Best Category Share** = Total Sales of that best category ÷ Total Sales. Then **Insight**: `In 2024, Bikes brought in 73% of sales.` using the selected year, Best Category and the share as a whole percentage.",
        starter: `${TS}\nBest Category = MAXX(TOPN(1, VALUES(Product[Category]), [Total Sales]), Product[Category])\nBest Category Share = \nInsight = `,
        solution: `${TS}\nBest Category = MAXX(TOPN(1, VALUES(Product[Category]), [Total Sales]), Product[Category])\nBest Category Share = DIVIDE(CALCULATE([Total Sales], TOPN(1, VALUES(Product[Category]), [Total Sales])), [Total Sales])\nInsight =\n    "In " & SELECTEDVALUE('Date'[Year]) & ", " & [Best Category]\n        & " brought in " & FORMAT([Best Category Share], "0%") & " of sales."`,
        check: by(["Insight"], [], { slicers: Y24, mustUse: ["FORMAT", "SELECTEDVALUE"] }),
        hints: ["Best Category Share = DIVIDE(CALCULATE([Total Sales], TOPN(1, VALUES(Product[Category]), [Total Sales])), [Total Sales])", 'Insight = "In " & SELECTEDVALUE(\'Date\'[Year]) & ", " & [Best Category] & " brought in " & FORMAT([Best Category Share], "0%") & " of sales."'],
        explain: "Change the year slicer and the sentence rewrites itself. That's a smart narrative you control word by word.",
      }),
      mcq(
        "Which insight sentence is most useful at the top of a sales page?",
        ["Sales by category", "Bikes brought in 73% of 2024 sales, so a bike stock-out hurts more than anything else", "Here is the data for 2024", "Accessories, Bikes, Clothing and Components sold"],
        1,
        "It states the finding and why it matters (what, then so what). The others describe the chart instead of saying what it shows.",
      ),
    ]),

    // ------------------------------------------------------------------ L5
    lesson("Presenting the insight", [
      concept(
        "What, so what, now what",
        "Before you build a slide, write its message as one sentence. Then make everything on the slide support it.\n\n1. **What** happened: the finding, with the number. *Online sales grew 18% in 2024.*\n2. **So what**: why it matters. *Online is now our biggest channel.*\n3. **Now what**: the decision or next step. *Move one store-staff role to online fulfilment.*\n\nUse the *what* (or the whole sentence) as the slide **title**: an **action title**, not a label like \"Sales by channel\". One message per slide; label the bars directly; note the source and date in a small footnote.",
        {
          analogy: "A newspaper headline: \"Rates rise to 6%\" tells you the story; \"Interest rate information\" makes you read the article to find out.",
          tip: "The Playbook page (in the Handbook menu) has the full checklist from question to slide.",
        },
      ),
      mcq(
        "Which is the best slide title?",
        ["Revenue analysis", "Q3 revenue by region", "The North region drove 60% of Q3 growth; extend its pilot to the South", "Revenue, region, Q3 (chart)"],
        2,
        "An action title gives the finding and the next step. A reader who only reads titles should still get the story.",
      ),
      match("Match the question to the chart that answers it best", [
        ["How did sales change month by month?", "Line chart"],
        ["Which product sells most?", "Bar chart, sorted"],
        ["Do bigger discounts bring bigger orders?", "Scatter plot"],
        ["How far are we from target this month?", "Card or bullet chart with the target"],
      ]),
      mcq(
        "A bar chart's axis starts at 90 instead of 0, so a 2% difference looks like double. What's the issue?",
        ["Nothing, it zooms in on the detail", "Bar length encodes the value, so bars must start at zero; truncating exaggerates differences (use a line or dot chart to zoom)", "The bars should be thicker", "It should be a pie chart"],
        1,
        "Bars are read by length, so a cut axis lies. Lines and dots are read by position and can zoom in honestly.",
      ),
      mcq(
        "You have 9 categories to compare as parts of a whole. Which works best for most readers?",
        ["A pie chart with 9 slices", "A sorted bar chart (or 100% stacked bar), labelled directly", "A 3D pie", "A table of 9 rows with no sorting"],
        1,
        "People compare lengths far more accurately than angles. Pies only work for 2 or 3 parts.",
      ),
      mcq(
        "Before you present a number, what's the most important check?",
        ["The colours match the brand", "It reconciles: totals match the source or a known figure, and filters (dates, categories) are what the title says", "The font is large", "There are many visuals"],
        1,
        "One wrong number costs the trust in every other number. Reconcile totals before you polish.",
      ),
    ]),
  ]),
];
