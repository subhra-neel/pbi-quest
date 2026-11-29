/**
 * DAX units 13–14: data modeling, and advanced patterns (scope, customer
 * analytics, Pareto/ABC, window functions, debugging, and the features that
 * live outside a measure: calculation groups, field parameters, RLS, performance).
 */
import { arrange, code, concept, fill, lesson, match, mcq, unit } from "./types";
import type { CheckSpec } from "@/lib/engines/types";

type Slicer = { column: string; values: (string | number | boolean)[] };
const by = (measures: string[], rows: string[], extra: Partial<CheckSpec> & { slicers?: Slicer[]; total?: boolean } = {}): CheckSpec => {
  const { slicers, total, ...rest } = extra;
  return { dax: { mode: "measure", measures, rows, slicers, total }, ...rest };
};

const TS = "Total Sales = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])";
const BUYERS = "Buyers = DISTINCTCOUNT(Sales[CustomerKey])";
const PREV = "Prev Month = CALCULATE([Total Sales], OFFSET(-1, ALLSELECTED('Date'[YearMonth]), ORDERBY('Date'[YearMonth])))";
const CUM = `Cumulative % =
VAR CurSales = [Total Sales]
VAR Running =
    SUMX(FILTER(ALLSELECTED(Product[Product]), [Total Sales] >= CurSales), [Total Sales])
RETURN
    DIVIDE(Running, CALCULATE([Total Sales], ALLSELECTED(Product[Product])))`;
const NEWC = `New Customers =
VAR Now = VALUES(Sales[CustomerKey])
VAR Before =
    CALCULATETABLE(
        VALUES(Sales[CustomerKey]),
        FILTER(ALL('Date'[Date]), 'Date'[Date] < MIN('Date'[Date]))
    )
RETURN
    COUNTROWS(EXCEPT(Now, Before))`;

export const daxAdvancedUnits = [
  // ------------------------------------------------------------------ U13
  unit("Data modeling for DAX", "Star schemas, relationships, filter direction and the model habits that make DAX simple.", [
    lesson("Star schema thinking", [
      concept(
        "Facts and dimensions",
        "Every good Power BI model has two kinds of table:\n\n- **Fact** tables record events or measurements: Sales lines, Expenses, Inventory snapshots. Many rows, mostly numbers and keys.\n- **Dimension** tables describe the things those events are about: Product, Customer, Date, Account. Few rows, lots of descriptive text.\n\nEach fact connects to each dimension with a one-to-many relationship. Drawn out it looks like a star, with facts in the middle.",
        {
          analogy: "Facts are till receipts; dimensions are the labels you sort them by: who bought, what, when. You don't rewrite the customer's address on every receipt; you write their customer number and look the rest up.",
          tip: "Open Dataset in the sidebar: Sales, Inventory, PurchaseOrders, Forecast, Expenses, Budget, Invoices and CashTransactions are facts; Product, Customer, Date and Account are dimensions.",
        },
      ),
      match("Fact or dimension?", [
        ["Sales", "Fact: one row per order line"],
        ["Product", "Dimension: one row per product"],
        ["Inventory", "Fact: a month-end snapshot per product"],
        ["Date", "Dimension: one row per day"],
      ]),
      mcq(
        "What is the grain of the Budget table?",
        ["One row per expense", "One row per Account per month", "One row per day", "One row per Account"],
        1,
        "Grain is what one row means. Budget is set per Account per MonthStart, so on a daily chart it only shows on the 1st of each month. Always report budgets at month level or above.",
      ),
      concept(
        "Filters flow downhill",
        "A relationship arrow points from the dimension (the one side) to the fact (the many side). Filters travel in that direction only: pick a Category and Sales is filtered. But a filter on Sales doesn't travel back to Customer.\n\nSo `COUNTROWS(Customer)` by Product[Category] shows all 10 customers in every category: nothing filters Customer. To count customers who **bought**, count them on the fact side: `DISTINCTCOUNT(Sales[CustomerKey])`.",
        {
          analogy: "Water flows downhill from the reservoir (dimension) to the houses (fact). Turning off one house's tap doesn't empty the reservoir.",
          code: "Buyers = DISTINCTCOUNT(Sales[CustomerKey])",
        },
      ),
      code({
        prompt: "`COUNTROWS(Customer)` shows 10 in every category. Change **Buyers** to count only the customers who bought something in the category. Shown by Product[Category].",
        starter: "Buyers = COUNTROWS(Customer)",
        solution: BUYERS,
        check: by(["Buyers"], ["Product[Category]"]),
        hints: ["Count the customer keys on the Sales side, where the category filter arrives.", "DISTINCTCOUNT(Sales[CustomerKey])"],
      }),
      concept(
        "CROSSFILTER: two-way, for one measure",
        "Sometimes you really need the filter to travel uphill, e.g. to list or count Customer rows that bought a product. `CROSSFILTER(Sales[CustomerKey], Customer[CustomerKey], BOTH)` inside CALCULATE makes that one relationship two-way **for that measure only**.\n\nSetting relationships to *Both* in the model affects every measure and can make filters ambiguous and slow, so most experts keep model relationships single-direction and switch on BOTH where it's needed. `NONE` does the opposite: it switches a relationship off for the calculation.",
        { code: "Buyers Two-Way =\nCALCULATE(\n    COUNTROWS(Customer),\n    CROSSFILTER(Sales[CustomerKey], Customer[CustomerKey], BOTH)\n)" },
      ),
      code({
        prompt: "Write **Buyers Two-Way**: count Customer rows, but use CROSSFILTER so Sales filters Customer. Shown by Product[Category]; it should match DISTINCTCOUNT.",
        starter: "Buyers Two-Way = COUNTROWS(Customer)",
        solution: "Buyers Two-Way = CALCULATE(COUNTROWS(Customer), CROSSFILTER(Sales[CustomerKey], Customer[CustomerKey], BOTH))",
        check: by(["Buyers Two-Way"], ["Product[Category]"], { mustUse: ["CROSSFILTER"] }),
        hints: ["CALCULATE(COUNTROWS(Customer), CROSSFILTER(…))", "CROSSFILTER(Sales[CustomerKey], Customer[CustomerKey], BOTH)"],
      }),
      fill("Make the relationship two-way inside this measure.", "CROSSFILTER(Sales[CustomerKey], Customer[CustomerKey], ___)", ["BOTH"], "BOTH lets filters flow both ways; NONE ignores the relationship; ONEWAY is the default.", ["BOTH", "NONE", "ONEWAY", "ALL"]),
    ]),
    lesson("Relationships in practice", [
      concept(
        "Role-playing dates",
        "Invoices has two dates: InvoiceDate (active relationship to Date) and PaidDate (inactive, the dashed line). Only one relationship between two tables can be active, so by default every invoice measure runs on InvoiceDate.\n\n\"Cash collected per year\" needs PaidDate, so switch relationships for that one measure with `USERELATIONSHIP`. Unpaid invoices have a blank PaidDate, so they drop out by themselves.",
        {
          analogy: "One person, two roles: the same Date table plays \"date invoiced\" in one measure and \"date paid\" in another, like an actor switching costumes.",
          code: "Collected =\nCALCULATE(\n    SUM(Invoices[Amount]),\n    USERELATIONSHIP(Invoices[PaidDate], 'Date'[Date])\n)",
        },
      ),
      code({
        prompt: "Create **Collected** = invoice amounts by the date they were **paid** (Invoices[PaidDate]). Shown by Date[Year] and Date[Quarter].",
        starter: "Collected = SUM(Invoices[Amount])",
        solution: "Collected = CALCULATE(SUM(Invoices[Amount]), USERELATIONSHIP(Invoices[PaidDate], 'Date'[Date]))",
        check: by(["Collected"], ["Date[Year]", "Date[Quarter]"], { mustUse: ["USERELATIONSHIP"] }),
        hints: ["CALCULATE(SUM(Invoices[Amount]), USERELATIONSHIP(…))", "USERELATIONSHIP(Invoices[PaidDate], 'Date'[Date])"],
      }),
      code({
        prompt: "Create **All Products Sales**: total sales that ignore the product filter, by switching the Sales–Product relationship **off** with CROSSFILTER NONE. (It's the denominator you'd use for a share-of-total.) Shown by Product[Category].",
        starter: `${TS}\nAll Products Sales = [Total Sales]`,
        solution: `${TS}\nAll Products Sales = CALCULATE([Total Sales], CROSSFILTER(Sales[ProductKey], Product[ProductKey], NONE))`,
        check: by(["All Products Sales"], ["Product[Category]"], { mustUse: ["CROSSFILTER"] }),
        hints: ["CROSSFILTER(Sales[ProductKey], Product[ProductKey], NONE) inside CALCULATE.", "With the relationship off, the category filter can't reach Sales."],
      }),
      mcq(
        "Targets is stored per Category and Year, with no relationship to Product. What's the cleanest way to show targets next to sales by Category?",
        ["Make the Product–Targets relationship many-to-many", "Apply the visible categories to Targets with TREATAS(VALUES(Product[Category]), Targets[Category])", "Copy the target onto every Sales row", "Use LOOKUPVALUE in a calculated column on Product"],
        1,
        "TREATAS makes a virtual relationship at the right grain without changing the model. (A Category dimension table would be the model-level fix.)",
      ),
      match("Match the relationship setting to what it means", [
        ["One-to-many", "One product, many sales lines"],
        ["Single direction", "Product filters Sales, not the reverse"],
        ["Both directions", "Filters flow both ways, for every measure"],
        ["Inactive (dashed)", "Used only when a measure calls USERELATIONSHIP"],
      ]),
      mcq(
        "Two fact tables need to share a Product filter. Why not relate Sales directly to Inventory?",
        ["Power BI forbids fact-to-fact relationships", "Fact-to-fact relationships are many-to-many and ambiguous; relate both facts to the shared Product dimension instead", "It would duplicate rows in Product", "Inventory has no ProductKey"],
        1,
        "Shared dimensions are how facts talk to each other. Pick a product and both Sales and Inventory filter, because both hang off Product.",
      ),
    ]),
    lesson("Model hygiene", [
      concept(
        "Habits that keep DAX simple",
        "- **Mark the Date table** as a date table and turn off *Auto date/time*: time intelligence then uses your calendar.\n- **Hide foreign keys** (Sales[ProductKey]) so report builders use the dimension columns instead.\n- **Measures over calculated columns** for anything you aggregate; columns cost memory on every row.\n- **Keep a measures table** so measures are easy to find.\n- **Integer keys and few columns on facts**: the model is compressed column by column, so fewer, simpler columns mean a smaller, faster model.",
        {
          analogy: "A well-run kitchen: labelled containers (dimensions), one prep station per job (facts), and nothing left out on the counter that nobody uses (hidden keys, unused columns).",
        },
      ),
      arrange(
        "Put the steps to build a star schema from a flat export in order.",
        ["Identify the facts and their grain", "Split out dimensions with unique keys", "Relate each fact to its dimensions (one-to-many)", "Mark the Date table", "Write measures"],
        ["Turn every relationship to Both"],
        "Grain first, then dimensions, then relationships. Only write measures once the shape is right; most \"hard DAX\" is a model problem.",
      ),
      mcq(
        "A matrix shows the same Total Sales on every Customer[Segment] row. What's the most likely cause?",
        ["The measure uses SUM instead of SUMX", "There's no active relationship between Customer and Sales (or it points the wrong way)", "The Segment column is text", "The visual needs a slicer"],
        1,
        "The same number on every row means the row filter isn't reaching the fact. Check the relationship exists, is active and filters from Customer to Sales.",
      ),
      mcq(
        "Why prefer a measure over a calculated column for Net Revenue?",
        ["Columns can't multiply", "A measure is computed at query time in the current filter context and takes no storage; a column is stored for every row", "Measures can't use RELATED", "Columns don't show in visuals"],
        1,
        "Use calculated columns for things you slice or filter by (a band, a flag). Use measures for numbers you aggregate.",
      ),
    ]),
  ]),

  // ------------------------------------------------------------------ U14
  unit("Advanced DAX patterns", "ISINSCOPE, new vs returning customers, Pareto/ABC, window functions, debugging, and the features around measures.", [
    lesson("Scope and hierarchy-aware measures", [
      concept(
        "Know which level you're on",
        "In a matrix, the same measure runs for product rows, category subtotals and the grand total. Some numbers only make sense at one level: a product **rank** at the total is just \"1\".\n\n`ISINSCOPE(Product[Product])` is TRUE when the current cell is grouped by Product, so you can return BLANK everywhere else.",
        {
          analogy: "A lift's floor display. The same button panel works on every floor, but \"you are on floor 3\" tells you what makes sense to do here.",
          code: "Product Rank =\nIF(\n    ISINSCOPE(Product[Product]),\n    RANKX(ALLSELECTED(Product[Product]), [Total Sales])\n)",
        },
      ),
      code({
        prompt: "**Product Rank** shows 1 on the Total row. Use ISINSCOPE so the rank only appears on product rows. Shown by Product[Product] with a total.",
        starter: `${TS}\nProduct Rank = RANKX(ALLSELECTED(Product[Product]), [Total Sales])`,
        solution: `${TS}\nProduct Rank = IF(ISINSCOPE(Product[Product]), RANKX(ALLSELECTED(Product[Product]), [Total Sales]))`,
        check: by(["Total Sales", "Product Rank"], ["Product[Product]"], { total: true, mustUse: ["ISINSCOPE"] }),
        hints: ["IF(ISINSCOPE(Product[Product]), <the RANKX>)", "With no third argument, IF returns BLANK when the test is FALSE."],
      }),
      mcq(
        "Why ALLSELECTED(Product[Product]) inside RANKX instead of VALUES(Product[Product])?",
        ["VALUES is slower", "On a product row VALUES has just one product, so every product would rank 1", "ALLSELECTED sorts the products", "VALUES ignores slicers"],
        1,
        "RANKX ranks the current value against a list. The list must be all the products on the visual, which ALLSELECTED gives you.",
      ),
    ]),
    lesson("Customer analytics", [
      concept(
        "New vs returning customers",
        "A customer is **new** in a period if they bought in it and never before. In DAX:\n\n1. `VALUES(Sales[CustomerKey])`: customers who bought now.\n2. The same list, but over all dates **before** the period starts.\n3. `EXCEPT(now, before)`: customers in the first list who aren't in the second.",
        {
          analogy: "A guest book at a café. Today's guests minus everyone who signed the book on any earlier day leaves today's first-timers.",
          code: NEWC,
        },
      ),
      code({
        prompt: "Create **New Customers**: customers buying in the period who never bought before it. Shown by Date[Year] and Date[Quarter].",
        starter: "New Customers = DISTINCTCOUNT(Sales[CustomerKey])",
        solution: NEWC,
        check: by(["New Customers"], ["Date[Year]", "Date[Quarter]"], { mustUse: ["EXCEPT"] }),
        hints: ["VAR Now = VALUES(Sales[CustomerKey])", "VAR Before = CALCULATETABLE(VALUES(Sales[CustomerKey]), FILTER(ALL('Date'[Date]), 'Date'[Date] < MIN('Date'[Date])))", "RETURN COUNTROWS(EXCEPT(Now, Before))"],
      }),
      code({
        prompt: "Now **Returning Customers** = buyers in the period minus new customers. Shown by Date[Year] and Date[Quarter].",
        starter: `${BUYERS}\n${NEWC}\nReturning Customers = `,
        solution: `${BUYERS}\n${NEWC}\nReturning Customers = [Buyers] - [New Customers]`,
        check: by(["Buyers", "New Customers", "Returning Customers"], ["Date[Year]", "Date[Quarter]"]),
        hints: ["Reuse the measures: [Buyers] - [New Customers]"],
        explain: "At the Total row every customer is new (nobody bought before the first date), so Returning is 0 there. Totals answer their own question.",
      }),
      concept(
        "Pareto and ABC classes",
        "Usually a few products make most of the money. **Cumulative %** ranks products by sales and adds up their share from the top: the first products that reach 80% are class **A**, up to 95% **B**, the rest **C**.\n\nThe trick: for the current product, sum the sales of every product that sold **at least as much**.",
        { code: CUM },
      ),
      code({
        prompt: "Create **Cumulative %** as described: for each product, the share of sales from products selling at least as much as it. Shown by Product[Product].",
        starter: `${TS}\nCumulative % = DIVIDE([Total Sales], CALCULATE([Total Sales], ALLSELECTED(Product[Product])))`,
        solution: `${TS}\n${CUM}`,
        check: by(["Cumulative %"], ["Product[Product]"], { total: false }),
        hints: ["VAR CurSales = [Total Sales]", "Sum [Total Sales] over FILTER(ALLSELECTED(Product[Product]), [Total Sales] >= CurSales)", "Divide by sales of all selected products."],
      }),
      code({
        prompt: "Add **ABC Class**: \"A\" up to 80% cumulative, \"B\" up to 95%, otherwise \"C\", and only on product rows (ISINSCOPE). Shown by Product[Product] with a total.",
        starter: `${TS}\n${CUM}\nABC Class = `,
        solution: `${TS}\n${CUM}\nABC Class =\nIF(\n    ISINSCOPE(Product[Product]) && NOT ISBLANK([Total Sales]),\n    SWITCH(TRUE(), [Cumulative %] <= 0.8, "A", [Cumulative %] <= 0.95, "B", "C")\n)`,
        check: by(["Total Sales", "ABC Class"], ["Product[Product]"], { total: true, mustUse: ["ISINSCOPE", "SWITCH"] }),
        hints: ['SWITCH(TRUE(), [Cumulative %] <= 0.8, "A", [Cumulative %] <= 0.95, "B", "C")', "Wrap it in IF(ISINSCOPE(Product[Product]) && NOT ISBLANK([Total Sales]), …) so the total and unsold products stay blank."],
      }),
    ]),
    lesson("Window functions", [
      concept(
        "OFFSET, WINDOW and INDEX",
        "Window functions look at rows **around** the current one in a sorted list:\n\n- `OFFSET(-1, relation, ORDERBY(col))`: the previous row.\n- `WINDOW(-2, REL, 0, REL, relation, ORDERBY(col))`: from two rows back to this one, for moving averages.\n- `INDEX(1, relation, ORDERBY(col))`: the first row.\n\nThe relation is usually `ALLSELECTED(column)`, every row on the visual. Add `PARTITIONBY(col)` to restart the list in each group, e.g. each year. Use them as CALCULATE filters or iterate them with AVERAGEX.",
        {
          analogy: "Seats in a theatre row, sorted by seat number. OFFSET(-1) is the seat to your left, WINDOW(-2, 0) is you and the two seats to your left, INDEX(1) is the aisle seat.",
          code: PREV,
        },
      ),
      code({
        prompt: "Create **Prev Month** with OFFSET: sales of the previous Date[YearMonth] on the visual. Shown by Date[YearMonth].",
        starter: `${TS}\nPrev Month = `,
        solution: `${TS}\n${PREV}`,
        check: by(["Total Sales", "Prev Month"], ["Date[YearMonth]"], { total: false, mustUse: ["OFFSET", "ORDERBY"] }),
        hints: ["CALCULATE([Total Sales], OFFSET(…))", "OFFSET(-1, ALLSELECTED('Date'[YearMonth]), ORDERBY('Date'[YearMonth]))"],
      }),
      code({
        prompt: "Create **MoM %** = change versus the previous month, using your Prev Month and DIVIDE. Shown by Date[YearMonth] for 2024.",
        starter: `${TS}\n${PREV}\nMoM % = `,
        solution: `${TS}\n${PREV}\nMoM % = DIVIDE([Total Sales] - [Prev Month], [Prev Month])`,
        check: by(["MoM %"], ["Date[YearMonth]"], { total: false, slicers: [{ column: "Date[Year]", values: [2024] }] }),
        hints: ["DIVIDE([Total Sales] - [Prev Month], [Prev Month])", "With only 2024 selected, January has no previous month on the visual, so it's blank."],
      }),
      code({
        prompt: "Create **3M Avg**: the average monthly sales over this month and the two before, using WINDOW. Shown by Date[YearMonth].",
        starter: `${TS}\n3M Avg = `,
        solution: `${TS}\n3M Avg = AVERAGEX(WINDOW(-2, REL, 0, REL, ALLSELECTED('Date'[YearMonth]), ORDERBY('Date'[YearMonth])), [Total Sales])`,
        check: by(["3M Avg"], ["Date[YearMonth]"], { total: false, mustUse: ["WINDOW"] }),
        hints: ["AVERAGEX(WINDOW(…), [Total Sales])", "WINDOW(-2, REL, 0, REL, ALLSELECTED('Date'[YearMonth]), ORDERBY('Date'[YearMonth]))"],
      }),
      code({
        prompt: "Create **Running in Year**: sales from the first month of the year to the current month, restarting each year. Use WINDOW from position 1 (ABS) to the current row (0, REL), PARTITIONBY('Date'[Year]). Shown by Date[Year] and Date[MonthNum].",
        starter: `${TS}\nRunning in Year = `,
        solution: `${TS}\nRunning in Year =\nCALCULATE(\n    [Total Sales],\n    WINDOW(1, ABS, 0, REL, ALLSELECTED('Date'[Year], 'Date'[MonthNum]), ORDERBY('Date'[MonthNum]), PARTITIONBY('Date'[Year]))\n)`,
        check: by(["Running in Year"], ["Date[Year]", "Date[MonthNum]"], { total: false, mustUse: ["WINDOW", "PARTITIONBY"] }),
        hints: ["The relation needs both columns: ALLSELECTED('Date'[Year], 'Date'[MonthNum])", "WINDOW(1, ABS, 0, REL, <relation>, ORDERBY('Date'[MonthNum]), PARTITIONBY('Date'[Year]))", "Use it as a CALCULATE filter."],
      }),
      mcq(
        "What does PARTITIONBY('Date'[Year]) do in a window function?",
        ["Sorts the rows by year", "Restarts the list for each year, so OFFSET(-1) in January finds nothing", "Filters to the current year only", "Groups the result by year"],
        1,
        "Partitions are separate lists. It's how you build running totals or previous-month lookups that reset at year boundaries.",
      ),
    ]),
    lesson("Debug the measure", [
      concept(
        "How to debug DAX",
        "When a number looks wrong, ask three questions:\n\n1. **What filter context** is this cell in? (Row, column, slicers, the total.)\n2. **What does each part return** on its own? Pull pieces into their own measures or VARs.\n3. **Is there a row context without context transition?** A column reference inside an iterator isn't filtered by the row; a measure reference is.\n\nEach exercise here starts with a real-world bug. Read the symptom, find the cause, fix it.",
        { analogy: "A doctor doesn't start with surgery. Symptom first, then tests on one organ at a time, then the fix." },
      ),
      code({
        prompt: "Symptom: **% of Total** shows 100% on every category. Fix it. Shown by Product[Category].",
        starter: `${TS}\n% of Total = DIVIDE([Total Sales], CALCULATE([Total Sales]))`,
        solution: `${TS}\n% of Total = DIVIDE([Total Sales], CALCULATE([Total Sales], ALL(Product)))`,
        check: by(["% of Total"], ["Product[Category]"]),
        hints: ["The denominator runs in the same filter context as the numerator.", "Remove the product filter in the denominator: CALCULATE([Total Sales], ALL(Product))"],
      }),
      code({
        prompt: "Symptom: **Product Rank** is 1 for every product. Fix it. Shown by Product[Product].",
        starter: `${TS}\nProduct Rank = RANKX(VALUES(Product[Product]), [Total Sales])`,
        solution: `${TS}\nProduct Rank = RANKX(ALL(Product[Product]), [Total Sales])`,
        check: by(["Product Rank"], ["Product[Product]"], { total: false }),
        hints: ["On a product row, how many products does VALUES(Product[Product]) return?", "Rank against every product: ALL(Product[Product])"],
      }),
      code({
        prompt: "Symptom: **Big Customers** (customers with over 10,000 in sales) counts all 10 customers in every segment. Fix it. Shown by Customer[Segment].",
        starter: `${TS}\nBig Customers = COUNTROWS(FILTER(Customer, SUMX(Sales, Sales[Quantity] * Sales[UnitPrice]) > 10000))`,
        solution: `${TS}\nBig Customers = COUNTROWS(FILTER(Customer, [Total Sales] > 10000))`,
        check: by(["Big Customers"], ["Customer[Segment]"]),
        hints: ["Inside FILTER there's a row context on Customer, but SUMX(Sales, …) isn't filtered by it.", "A measure reference adds context transition: FILTER(Customer, [Total Sales] > 10000)"],
      }),
      code({
        prompt: "Symptom: **Sales YTD** restarts every month instead of every year. Fix it. Shown by Date[YearMonth].",
        starter: `${TS}\nSales YTD = CALCULATE([Total Sales], DATESMTD('Date'[Date]))`,
        solution: `${TS}\nSales YTD = CALCULATE([Total Sales], DATESYTD('Date'[Date]))`,
        check: by(["Sales YTD"], ["Date[YearMonth]"], { total: false }),
        hints: ["MTD = month to date. Which function accumulates over the year?"],
      }),
      mcq(
        "A measure is right on every row but the Total is wrong. What does that usually mean?",
        ["The data has errors", "The measure's logic doesn't add up the way the rows do: the total is evaluated in its own filter context, not as the sum of the rows", "The visual is broken", "You need a calculated column"],
        1,
        "Totals aren't sums of the visible rows; they're the measure run with no row filter. If you need the sum of row results, iterate: SUMX(VALUES(Product[Product]), [Your Measure]).",
      ),
    ]),
    lesson("Calculation groups, RLS and performance", [
      concept(
        "Calculation groups",
        "Writing Sales YTD, Sales PY, Margin YTD, Margin PY… multiplies measures. A **calculation group** defines the time logic once, with `SELECTEDMEASURE()` standing for whatever measure is on the visual. You create them in Model view (or Tabular Editor), not in a measure.",
        {
          analogy: "Camera filters. You don't buy a new camera for black-and-white; you screw a filter onto the lens and it works with whatever you point it at.",
          code: "-- Calculation items in a \"Time\" calculation group\nCurrent = SELECTEDMEASURE()\nYTD     = CALCULATE(SELECTEDMEASURE(), DATESYTD('Date'[Date]))\nPY      = CALCULATE(SELECTEDMEASURE(), SAMEPERIODLASTYEAR('Date'[Date]))",
        },
      ),
      mcq(
        "Inside a calculation item, what does SELECTEDMEASURE() return?",
        ["The first measure in the model", "Whichever measure the visual is currently evaluating", "The measure selected in a slicer", "BLANK"],
        1,
        "That's what makes one YTD item work for Sales, Margin, Units and every other measure.",
      ),
      concept(
        "Field parameters and dynamic formats",
        "**Field parameters** (Modeling → New parameter → Fields) let report users swap which measure or column a visual shows from a slicer, without bookmarks. Power BI builds a small table with `NAMEOF('Measure')` entries.\n\n**Dynamic format strings** let one measure show as %, currency or units depending on context, often paired with calculation groups.",
        { code: "Metric = {\n    (\"Sales\", NAMEOF([Total Sales]), 0),\n    (\"Margin %\", NAMEOF([Gross Margin %]), 1)\n}" },
      ),
      concept(
        "Row-level security",
        "RLS filters what each viewer can see. A role has a DAX filter on a table, e.g. a sales manager sees only their region. **Dynamic RLS** uses a mapping table of emails and `USERPRINCIPALNAME()`, so one role serves everyone:\n\n`[ManagerEmail] = USERPRINCIPALNAME()` on a Region table filters every fact related to it.",
        {
          analogy: "Hotel key cards. Same building, same lifts, but your card only opens your floor.",
          code: "-- Role filter on the Region table\n[ManagerEmail] = USERPRINCIPALNAME()",
        },
      ),
      mcq(
        "Where does a dynamic RLS filter usually go?",
        ["On the fact table, comparing every row to the user", "On a small dimension or user-mapping table, letting relationships carry it to the facts", "In every measure", "In Power Query"],
        1,
        "Filtering a small table is cheap, and relationships do the rest. Test it with Modeling → View as.",
      ),
      concept(
        "Performance habits",
        "- Store repeated expressions in **VARs** so they're computed once.\n- Filter **columns, not tables**: `CALCULATE([Sales], Product[Color] = \"Red\")` beats `FILTER(Product, …)` over a whole table.\n- Avoid iterators over big facts that call measures row by row (context transition on millions of rows).\n- Measure first: **Performance Analyzer** in Power BI Desktop shows each visual's DAX time; **DAX Studio** shows Server Timings and the query plan.",
        { analogy: "Cooking for a crowd: chop the onions once (VAR), grab the one spice jar you need rather than emptying the cupboard (column filter), and time each dish before redesigning the menu." },
      ),
      mcq(
        "Which filter is usually faster, and why? A: CALCULATE([Sales], Product[Color] = \"Red\")  B: CALCULATE([Sales], FILTER(Product, Product[Color] = \"Red\"))",
        ["B, because FILTER is explicit", "A, because it filters one column instead of iterating every row and column of Product", "They're always identical", "B, because it keeps other filters"],
        1,
        "A boolean filter becomes FILTER(ALL(Product[Color]), …): one small column. B iterates the whole expanded Product table and also overrides other Product filters.",
      ),
    ]),
  ]),
];
