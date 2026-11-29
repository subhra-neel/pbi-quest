/**
 * DAX units 15–16: visual calculations (graded on the visual's own matrix by
 * the visual-calculation evaluator) and the DAX query view in practice.
 */
import { code, concept, fill, lesson, match, mcq, unit } from "./types";
import type { CheckSpec } from "@/lib/engines/types";

type Slicer = { column: string; values: (string | number | boolean)[] };
const Y24: Slicer[] = [{ column: "Date[Year]", values: [2024] }];
const visual = (rows: string[], extra: Partial<CheckSpec> & { slicers?: Slicer[] } = {}): CheckSpec => {
  const { slicers, ...rest } = extra;
  return { dax: { mode: "visual", measures: ["Total Sales"], rows, slicers }, ...rest };
};
const query = (extra: Partial<CheckSpec> = {}): CheckSpec => ({ dax: { mode: "query" }, ...extra });

const TS = "Total Sales = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])";
const DEFS = `DEFINE
    MEASURE Sales[Net Revenue] = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice] * (1 - Sales[Discount]))
    MEASURE Sales[COGS] = SUMX(Sales, Sales[Quantity] * RELATED(Product[UnitCost]))
    MEASURE Sales[Gross Margin %] = DIVIDE([Net Revenue] - [COGS], [Net Revenue])`;

export const daxModernUnits = [
  // ------------------------------------------------------------------ U15
  unit("Visual calculations", "DAX that runs on the visual itself: running sums, moving averages, versus previous, percent of parent and grand total.", [
    lesson("Calculations on the visual", [
      concept(
        "DAX on the visual, not the model",
        "A **visual calculation** is written on one visual and works on the numbers that visual already shows. It can see the rows of the matrix, so \"previous row\", \"running total\" and \"percent of the total row\" become one short function instead of a CALCULATE with time intelligence or ALLSELECTED.\n\nIn Power BI Desktop: select a visual, choose **New visual calculation** on the Home ribbon, and type the formula in the bar that opens above the visual's matrix. It refers to the visual's fields by name, e.g. `[Total Sales]`. It lives on that visual only and isn't added to the model.",
        {
          analogy: "Formulas written in the margin of a printed report. They work off the numbers already on the page, quickly, but they belong to that page; the next report doesn't have them.",
          code: "Running total = RUNNINGSUM([Total Sales])",
          tip: "In these exercises the first line defines the model measure Total Sales (already on the visual); every other line is a visual calculation.",
        },
      ),
      code({
        prompt: "The visual shows Total Sales by Date[YearMonth] for 2024. Add a visual calculation **Running total** with RUNNINGSUM.",
        starter: `${TS}\nRunning total = `,
        solution: `${TS}\nRunning total = RUNNINGSUM([Total Sales])`,
        check: visual(["Date[YearMonth]"], { slicers: Y24, mustUse: ["RUNNINGSUM"] }),
        hints: ["RUNNINGSUM([Total Sales])"],
      }),
      code({
        prompt: "Add **3-month average** with MOVINGAVERAGE over a window of 3 rows.",
        starter: `${TS}\n3-month average = `,
        solution: `${TS}\n3-month average = MOVINGAVERAGE([Total Sales], 3)`,
        check: visual(["Date[YearMonth]"], { slicers: Y24, mustUse: ["MOVINGAVERAGE"] }),
        hints: ["MOVINGAVERAGE([Total Sales], 3)", "The first two months average what's available so far."],
      }),
      code({
        prompt: "Add two visual calculations: **Change** = Total Sales minus the previous month's (PREVIOUS), and **Change %** = that change divided by the previous month (DIVIDE).",
        starter: `${TS}\nChange = \nChange % = `,
        solution: `${TS}\nChange = [Total Sales] - PREVIOUS([Total Sales])\nChange % = DIVIDE([Change], PREVIOUS([Total Sales]))`,
        check: visual(["Date[YearMonth]"], { slicers: Y24, mustUse: ["PREVIOUS", "DIVIDE"] }),
        hints: ["Change = [Total Sales] - PREVIOUS([Total Sales])", "A visual calculation can use another one: DIVIDE([Change], PREVIOUS([Total Sales]))"],
        explain: "January has no previous row on this visual, so its change is the whole month and Change % is blank.",
      }),
      mcq(
        "When is a model measure the better choice than a visual calculation?",
        ["Never, visual calculations replace measures", "When the logic must be reused in other visuals or reports, filtered by slicers in other pages, or used by other measures", "When the visual is a matrix", "When you need a running total"],
        1,
        "Visual calculations are local to one visual. Business definitions that many visuals share (Gross Margin %, Active Customers) belong in the model.",
      ),
    ]),
    lesson("Parents, totals and resets", [
      concept(
        "Move up the hierarchy",
        "A matrix with Year then Month has levels: months, year subtotals, the grand total.\n\n- `COLLAPSE([Total Sales], ROWS)` is the value one level up (the month's year).\n- `COLLAPSEALL([Total Sales], ROWS)` is the grand total.\n- Window functions take a **reset**: `RUNNINGSUM([Total Sales], HIGHESTPARENT)` restarts at each year, giving a year-to-date in one line.",
        {
          analogy: "An org chart. COLLAPSE asks your manager, COLLAPSEALL asks the CEO, and a reset starts the count again in every department.",
          code: "% of year = DIVIDE([Total Sales], COLLAPSE([Total Sales], ROWS))\nYTD = RUNNINGSUM([Total Sales], HIGHESTPARENT)",
        },
      ),
      code({
        prompt: "The visual shows Total Sales by Product[Category]. Add **% of total** = each category's share of the grand total, using COLLAPSEALL.",
        starter: `${TS}\n% of total = `,
        solution: `${TS}\n% of total = DIVIDE([Total Sales], COLLAPSEALL([Total Sales], ROWS))`,
        check: visual(["Product[Category]"], { mustUse: ["COLLAPSEALL"] }),
        hints: ["DIVIDE([Total Sales], COLLAPSEALL([Total Sales], ROWS))"],
      }),
      code({
        prompt: "Now the rows are Date[Year] then Date[MonthNum]. Add **% of year** = each month's share of its year, using COLLAPSE.",
        starter: `${TS}\n% of year = `,
        solution: `${TS}\n% of year = DIVIDE([Total Sales], COLLAPSE([Total Sales], ROWS))`,
        check: visual(["Date[Year]", "Date[MonthNum]"], { mustUse: ["COLLAPSE"] }),
        hints: ["COLLAPSE([Total Sales], ROWS) is the year subtotal for each month row.", "DIVIDE([Total Sales], COLLAPSE([Total Sales], ROWS))"],
      }),
      code({
        prompt: "Add **YTD**: a running total that restarts every year (reset HIGHESTPARENT). Rows: Date[Year], Date[MonthNum].",
        starter: `${TS}\nYTD = RUNNINGSUM([Total Sales])`,
        solution: `${TS}\nYTD = RUNNINGSUM([Total Sales], HIGHESTPARENT)`,
        check: visual(["Date[Year]", "Date[MonthNum]"], { mustUse: ["HIGHESTPARENT"] }),
        hints: ["Without a reset the running total carries on from 2023 into 2024.", "RUNNINGSUM([Total Sales], HIGHESTPARENT)"],
      }),
      fill("Restart the running total at each year.", "RUNNINGSUM([Total Sales], ___)", ["HIGHESTPARENT"], "HIGHESTPARENT resets at the top level of the hierarchy; LOWESTPARENT at the level just above the rows.", ["HIGHESTPARENT", "LOWESTPARENT", "NONE", "ALL"]),
      match("Match the visual calculation template to its function", [
        ["Running sum", "RUNNINGSUM"],
        ["Moving average", "MOVINGAVERAGE"],
        ["Versus previous", "PREVIOUS"],
        ["Percent of grand total", "COLLAPSEALL"],
      ]),
      concept(
        "Good habits with visual calculations",
        "- Fields you only need for a calculation can be **hidden** on the visual, so the chart shows just the result.\n- Visual calculations only see the visual's fields. If you need Product[UnitCost], put it on the visual (hidden) or use a model measure.\n- Use the **templates** (Running sum, Moving average, Percent of parent, Versus previous…) to get the formula started, then edit it.\n- Because they work on the already-aggregated visual, they're usually fast, but they can't be reused elsewhere.",
        { analogy: "Scaffolding on one building: quick to put up for the job at hand, but you don't move it to the next site; you build that one properly into the model." },
      ),
    ]),
  ]),

  // ------------------------------------------------------------------ U16
  unit("DAX query view in practice", "Test measures before adding them, debug them piece by piece, and inspect the model and data with queries.", [
    lesson("Test before you commit", [
      concept(
        "A test kitchen for measures",
        "The **DAX query view** (the fourth view on the left of Power BI Desktop) runs DAX queries against your model. The professional workflow:\n\n1. Write the measure under `DEFINE MEASURE` in a query.\n2. `EVALUATE` it by the columns you care about, with filters, and check the numbers.\n3. When it's right, click **Update model: Add new measure** (the link that appears above the DEFINE line) to save it to the model.\n\nNothing touches the model until step 3.",
        {
          analogy: "A test kitchen: you cook a new dish for the chefs to taste before it goes on the menu.",
          code: `${DEFS}\nEVALUATE\nSUMMARIZECOLUMNS(\n    Product[Category],\n    TREATAS({2024}, 'Date'[Year]),\n    "Net Revenue", [Net Revenue],\n    "Margin %", [Gross Margin %]\n)\nORDER BY [Net Revenue] DESC`,
        },
      ),
      code({
        prompt: "The three measures are defined. Evaluate them for **2024 only**: SUMMARIZECOLUMNS by Product[Category] with `TREATAS({2024}, 'Date'[Year])` as a filter, returning \"Net Revenue\" and \"Margin %\", ordered by Net Revenue descending.",
        starter: `${DEFS}\nEVALUATE\n`,
        solution: `${DEFS}\nEVALUATE\nSUMMARIZECOLUMNS(\n    Product[Category],\n    TREATAS({2024}, 'Date'[Year]),\n    "Net Revenue", [Net Revenue],\n    "Margin %", [Gross Margin %]\n)\nORDER BY [Net Revenue] DESC`,
        check: query({ mustUse: ["SUMMARIZECOLUMNS", "TREATAS"] }),
        hints: ["A table argument inside SUMMARIZECOLUMNS filters it, like a slicer.", "TREATAS({2024}, 'Date'[Year])", "ORDER BY [Net Revenue] DESC goes after the EVALUATE expression."],
      }),
      code({
        prompt: "Debug a margin by showing its **parts** side by side. For 2024 by Product[Product], return \"Net Revenue\", \"COGS\" and \"Margin %\", ordered by Margin % ascending (worst first).",
        starter: `${DEFS}\nEVALUATE\nSUMMARIZECOLUMNS(Product[Product], "Margin %", [Gross Margin %])`,
        solution: `${DEFS}\nEVALUATE\nSUMMARIZECOLUMNS(\n    Product[Product],\n    TREATAS({2024}, 'Date'[Year]),\n    "Net Revenue", [Net Revenue],\n    "COGS", [COGS],\n    "Margin %", [Gross Margin %]\n)\nORDER BY [Margin %] ASC`,
        check: query({ mustUse: ["TREATAS"] }),
        hints: ["Add TREATAS({2024}, 'Date'[Year]) and the two extra columns.", "ORDER BY [Margin %] ASC"],
        explain: "Seeing numerator, denominator and result together is the fastest way to find a wrong measure: you can tell at a glance which part is off.",
      }),
      code({
        prompt: "Make the year a **query variable**: add `VAR Yr = 2024` under DEFINE and use it in TREATAS, returning Customer[Segment] with \"Net Revenue\".",
        starter: `${DEFS}\nEVALUATE\nSUMMARIZECOLUMNS(Customer[Segment], TREATAS({2024}, 'Date'[Year]), "Net Revenue", [Net Revenue])`,
        solution: `${DEFS}\n    VAR Yr = 2024\nEVALUATE\nSUMMARIZECOLUMNS(Customer[Segment], TREATAS({Yr}, 'Date'[Year]), "Net Revenue", [Net Revenue])`,
        check: query({ mustUse: ["VAR"] }),
        hints: ["Inside DEFINE: VAR Yr = 2024", "TREATAS({Yr}, 'Date'[Year])"],
        explain: "Change one line and the whole query re-runs for another year, handy when you test the same measure across periods.",
      }),
      mcq(
        "You've tested a new measure in the DAX query view and it's right. How do you add it to the model without retyping it?",
        ["Copy it into Power Query", "Click \"Update model: Add new measure\" above its DEFINE MEASURE line", "Export the query", "It's added automatically when the query runs"],
        1,
        "Queries never change the model by themselves. The update link (CodeLens) saves the definition as a real measure.",
      ),
    ]),
    lesson("Inspect the model and the data", [
      concept(
        "Quick checks with queries",
        "Queries are also the fastest way to check data and models:\n\n- `ROW(\"Name\", expression, …)` returns a single row: great for a few totals side by side.\n- Right-click a table or column in the Data pane → **Quick queries** gives ready-made queries such as the top 100 rows or column statistics.\n- `INFO.VIEW.TABLES()`, `INFO.VIEW.COLUMNS()`, `INFO.VIEW.MEASURES()` and `INFO.VIEW.RELATIONSHIPS()` describe the model itself.\n- Performance Analyzer can send a slow visual's query to the DAX query view to dig in.",
        {
          analogy: "A mechanic's diagnostic plug: no need to take the engine apart, just read the numbers.",
          code: "EVALUATE\nROW(\"Rows\", COUNTROWS(Sales), \"Orders\", DISTINCTCOUNT(Sales[OrderID]))",
        },
      ),
      code({
        prompt: "Column statistics for Sales in one row: \"Rows\" (COUNTROWS), \"Min qty\" and \"Max qty\" (Quantity), and \"Distinct orders\" (DISTINCTCOUNT of OrderID).",
        starter: "EVALUATE\nROW(\"Rows\", COUNTROWS(Sales))",
        solution: "EVALUATE\nROW(\n    \"Rows\", COUNTROWS(Sales),\n    \"Min qty\", MIN(Sales[Quantity]),\n    \"Max qty\", MAX(Sales[Quantity]),\n    \"Distinct orders\", DISTINCTCOUNT(Sales[OrderID])\n)",
        check: query({ mustUse: ["ROW"] }),
        hints: ["ROW takes pairs: \"Name\", expression, \"Name\", expression…"],
        explain: "Rows equals distinct orders (360), so OrderID is unique per line: safe to use as a key.",
      }),
      code({
        prompt: "Find **duplicate expense rows**: group Expenses by ExpenseDate, Vendor and Amount with a \"Rows\" count, and keep groups with more than one row.",
        starter: "EVALUATE\nSUMMARIZECOLUMNS(Expenses[Vendor], \"Rows\", COUNTROWS(Expenses))",
        solution: "EVALUATE\nFILTER(\n    SUMMARIZECOLUMNS(Expenses[ExpenseDate], Expenses[Vendor], Expenses[Amount], \"Rows\", COUNTROWS(Expenses)),\n    [Rows] > 1\n)",
        check: query({ mustUse: ["FILTER"] }),
        hints: ["SUMMARIZECOLUMNS(Expenses[ExpenseDate], Expenses[Vendor], Expenses[Amount], \"Rows\", COUNTROWS(Expenses))", "Wrap it: FILTER(…, [Rows] > 1)"],
        explain: "The Meta Ads bill of 5 June 2024 was entered twice.",
      }),
      code({
        prompt: "List the model's **inactive relationships** with INFO.VIEW.RELATIONSHIPS(): keep rows where [IsActive] is FALSE and return \"From\" = FromTable & \"[\" & FromColumn & \"]\" and \"To\" = ToTable.",
        starter: "EVALUATE\nINFO.VIEW.RELATIONSHIPS()",
        solution: "EVALUATE\nSELECTCOLUMNS(\n    FILTER(INFO.VIEW.RELATIONSHIPS(), [IsActive] = FALSE()),\n    \"From\", [FromTable] & \"[\" & [FromColumn] & \"]\",\n    \"To\", [ToTable]\n)",
        check: query({ mustUse: ["INFO.VIEW.RELATIONSHIPS", "SELECTCOLUMNS"] }),
        hints: ["FILTER(INFO.VIEW.RELATIONSHIPS(), [IsActive] = FALSE())", "SELECTCOLUMNS(…, \"From\", [FromTable] & \"[\" & [FromColumn] & \"]\", \"To\", [ToTable])"],
        explain: "Every second date (ship, received, paid) is inactive, so measures need USERELATIONSHIP to use them. (In Power BI the function returns a few more columns than this practice version.)",
      }),
      mcq(
        "A matrix visual is slow. What's a good first step using the query view?",
        ["Delete the visual", "In Performance Analyzer, send the visual's query to the DAX query view, then run and simplify its measures there", "Turn off the Date table", "Switch every relationship to Both"],
        1,
        "Seeing the exact query the visual runs lets you test changes one measure at a time. DAX Studio adds server timings for deeper analysis.",
      ),
    ]),
  ]),
];
