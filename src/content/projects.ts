/**
 * Capstone projects: business cases solved end to end across languages,
 * each with a Power BI Desktop lab whose target numbers are checked by tests.
 */
import { code, concept, mcq } from "./types";
import { buildProject, type Project } from "./project-types";

type Slicer = { column: string; values: (string | number | boolean)[] };
const Y24: Slicer[] = [{ column: "Date[Year]", values: [2024] }];
const m = (measures: string[], rows: string[], slicers?: Slicer[], extra: Record<string, unknown> = {}) => ({ dax: { mode: "measure" as const, measures, rows, slicers }, ...extra });

// Shared DAX
const NR = "Net Revenue = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice] * (1 - Sales[Discount]))";
const COGS = "COGS = SUMX(Sales, Sales[Quantity] * RELATED(Product[UnitCost]))";
const GP = "Gross Profit = [Net Revenue] - [COGS]";
const GM = "Gross Margin % = DIVIDE([Gross Profit], [Net Revenue])";
const GPPY = "Gross Profit PY = CALCULATE([Gross Profit], SAMEPERIODLASTYEAR('Date'[Date]))";
const ACT = "Actual = SUM(Expenses[Amount])";
const BUD = "Budget = SUM(Budget[BudgetAmount])";
const VAR = "Variance = [Actual] - [Budget]";
const VARP = "Variance % = DIVIDE([Variance], [Budget])";
const NET = "Net Cash Flow = SUM(CashTransactions[Amount])";
const BAL = "Cash Balance =\nCALCULATE(\n    [Net Cash Flow],\n    FILTER(ALL('Date'[Date]), 'Date'[Date] <= MAX('Date'[Date]))\n)";
const LOW = "Lowest Month-End Balance = MINX(VALUES('Date'[YearMonth]), [Cash Balance])";
const OOS = "Days Out of Stock = SUM(Inventory[DaysOutOfStock])";
const VALUE = "Stock Value = CALCULATE(SUMX(Inventory, Inventory[ClosingUnits] * Inventory[UnitCost]), LASTDATE('Date'[Date]))";
const RUSH = "Rush Orders = CALCULATE(COUNTROWS(PurchaseOrders), PurchaseOrders[Expedited] = TRUE())";

// Shared Python
const MONTHLY_PROFIT = `import numpy as np
import pandas as pd
d = dataset.merge(Product[["ProductKey", "UnitCost"]], on="ProductKey")
d["Profit"] = d["Quantity"] * (d["UnitPrice"] * (1 - d["Discount"]) - d["UnitCost"])
monthly = d.groupby(d["OrderDate"].dt.to_period("M"))["Profit"].sum()
t = np.arange(1, len(monthly) + 1)`;

const profitability = buildProject({
  id: "profit",
  title: "Profitability prediction dashboard",
  question: "Which products actually make us money, is it getting better, and what profit should we plan for next quarter?",
  summary: "Clean the sales lines in Power Query, build the profit measures in DAX, reconcile them in SQL, then forecast and chart profit in Python.",
  outcome: "A profit model, margin measures, a reconciled check, a next-quarter forecast and a forecast chart you can drop into a Python visual.",
  tables: ["Sales", "Product", "Date"],
  steps: [
    {
      lang: "dax",
      title: "The brief",
      ex: concept(
        "The brief",
        "Pedal & Co's owner wants one page that answers three questions: **where does profit come from, is it improving, and what should we expect next quarter?**\n\nYou'll build it the way a Power BI developer would:\n\n1. **Power Query** shapes order lines into a profit table.\n2. **DAX** measures give revenue, cost, profit and margin in any slice.\n3. **SQL** reconciles the numbers against the source, because a dashboard nobody trusts is worse than none.\n4. **Python** forecasts next quarter and draws the chart.",
        { analogy: "Building a house: Power Query pours the foundations, DAX does the wiring, SQL is the building inspector, and Python is the architect's drawing of what it'll look like next year." },
      ),
    },
    {
      lang: "m",
      title: "Build the profit table",
      ex: code({
        prompt: "**Power Query.** Merge Product's UnitCost and Category onto Sales, add **NetRevenue** = Quantity × UnitPrice × (1 − Discount) and **Profit** = NetRevenue − Quantity × UnitCost, then group by Category with the sums of NetRevenue and Profit.",
        starter:
          'let\n    Source = Sales,\n    Merged = Table.NestedJoin(Source, {"ProductKey"}, Product, {"ProductKey"}, "P", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, "P", {"UnitCost", "Category"}),\n    Result = Expanded\nin\n    Result',
        solution:
          'let\n    Source = Sales,\n    Merged = Table.NestedJoin(Source, {"ProductKey"}, Product, {"ProductKey"}, "P", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, "P", {"UnitCost", "Category"}),\n    Revenue = Table.AddColumn(Expanded, "NetRevenue", each [Quantity] * [UnitPrice] * (1 - [Discount]), type number),\n    Profit = Table.AddColumn(Revenue, "Profit", each [NetRevenue] - [Quantity] * [UnitCost], type number),\n    Result = Table.Group(Profit, {"Category"}, {{"NetRevenue", each List.Sum([NetRevenue]), type number}, {"Profit", each List.Sum([Profit]), type number}})\nin\n    Result',
        check: { mustUse: ["Table.Group"] },
        hints: ['Table.AddColumn(Expanded, "NetRevenue", each [Quantity] * [UnitPrice] * (1 - [Discount]), type number)', 'Profit = [NetRevenue] - [Quantity] * [UnitCost]', 'Table.Group(Profit, {"Category"}, {{"NetRevenue", each List.Sum([NetRevenue]), type number}, {"Profit", each List.Sum([Profit]), type number}})'],
      }),
    },
    {
      lang: "dax",
      title: "Profit and margin measures",
      ex: code({
        prompt: "**DAX.** Net Revenue and COGS are given. Add **Gross Profit** and **Gross Margin %**. Shown by Product[Category].",
        starter: `${NR}\n${COGS}\nGross Profit = \nGross Margin % = `,
        solution: `${NR}\n${COGS}\n${GP}\n${GM}`,
        check: m(["Net Revenue", "Gross Profit", "Gross Margin %"], ["Product[Category]"]),
        hints: ["Gross Profit = [Net Revenue] - [COGS]", "Gross Margin % = DIVIDE([Gross Profit], [Net Revenue])"],
      }),
    },
    {
      lang: "dax",
      title: "Is profit improving?",
      ex: code({
        prompt: "**Is it improving?** Add **Gross Profit PY** (same period last year) and **Profit YoY %**. Shown by Product[Category] for 2024.",
        starter: `${NR}\n${COGS}\n${GP}\nGross Profit PY = \nProfit YoY % = `,
        solution: `${NR}\n${COGS}\n${GP}\n${GPPY}\nProfit YoY % = DIVIDE([Gross Profit] - [Gross Profit PY], [Gross Profit PY])`,
        check: m(["Gross Profit", "Gross Profit PY", "Profit YoY %"], ["Product[Category]"], Y24, { mustUse: ["SAMEPERIODLASTYEAR"] }),
        hints: ["CALCULATE([Gross Profit], SAMEPERIODLASTYEAR('Date'[Date]))", "DIVIDE([Gross Profit] - [Gross Profit PY], [Gross Profit PY])"],
      }),
    },
    {
      lang: "sql",
      title: "Reconcile the numbers",
      ex: code({
        prompt: "**Reconcile in SQL.** Independently compute 2024 **Profit** per Category straight from the tables (net revenue minus Quantity × UnitCost), ordered by Profit descending. It should match the DAX Gross Profit for 2024.",
        starter: "SELECT p.Category, SUM(s.Quantity * s.UnitPrice) AS Profit\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nGROUP BY p.Category;",
        solution:
          "SELECT p.Category,\n  SUM(s.Quantity * s.UnitPrice * (1 - s.Discount) - s.Quantity * p.UnitCost) AS Profit\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE YEAR(s.OrderDate) = 2024\nGROUP BY p.Category\nORDER BY Profit DESC;",
        check: {},
        hints: ["Profit per line = Quantity × UnitPrice × (1 − Discount) − Quantity × UnitCost", "WHERE YEAR(s.OrderDate) = 2024", "ORDER BY Profit DESC"],
        explain: "Two independent routes, one answer: that's what lets you sign off a dashboard.",
      }),
    },
    {
      lang: "python",
      title: "Forecast next quarter",
      ex: code({
        prompt: "**Forecast.** `monthly` is profit per month (24 months) and `t` numbers them. Fit a straight trend with `np.polyfit` and forecast **January–March 2025** (t = 25, 26, 27). Return **Month** (\"2025-01\"…) and **ForecastProfit** rounded to whole numbers.",
        starter: `${MONTHLY_PROFIT}\n\nresult = pd.DataFrame({"Month": ["2025-01", "2025-02", "2025-03"], "ForecastProfit": [0, 0, 0]})`,
        solution: `${MONTHLY_PROFIT}\n\nslope, intercept = np.polyfit(t, monthly.values, 1)\nfuture = np.arange(25, 28)\nresult = pd.DataFrame({"Month": ["2025-01", "2025-02", "2025-03"], "ForecastProfit": (intercept + slope * future).round(0)})`,
        check: { dataset: "Sales", mustUse: ["polyfit"] },
        hints: ["slope, intercept = np.polyfit(t, monthly.values, 1)", "future = np.arange(25, 28)", "intercept + slope * future"],
      }),
    },
    {
      lang: "python",
      title: "Chart actuals and forecast",
      ex: code({
        prompt: "**The chart.** Plot actual monthly profit in grey and the 3-month forecast as a **dashed** accent line (`linestyle=\"--\"`) continuing from the last actual month. Hide the top and right spines and give it a takeaway title (20+ characters).",
        starter: `${MONTHLY_PROFIT}\nimport matplotlib.pyplot as plt\nslope, intercept = np.polyfit(t, monthly.values, 1)\n\nfig, ax = plt.subplots(figsize=(8, 4))\nax.plot(t, monthly.values)`,
        solution: `${MONTHLY_PROFIT}\nimport matplotlib.pyplot as plt\nslope, intercept = np.polyfit(t, monthly.values, 1)\n\nfuture = np.arange(24, 28)\nfig, ax = plt.subplots(figsize=(8, 4))\nax.plot(t, monthly.values, color="#8A919C", linewidth=2)\nax.plot(future, intercept + slope * future, color="#2563EB", linewidth=2.5, linestyle="--")\nax.text(27.3, intercept + slope * 27, "Forecast", color="#2563EB", va="center")\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("Profit keeps climbing into early 2025", loc="left")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          chartCheck: `assert ax is not None, "Start with fig, ax = plt.subplots()."
assert len(ax.lines) >= 2, "Draw two lines: the actual profit and the forecast."
assert any(l.get_linestyle() in ("--", "dashed") for l in ax.lines), 'Draw the forecast dashed: linestyle="--"'
assert not ax.spines["top"].get_visible() and not ax.spines["right"].get_visible(), 'Hide the top and right spines: ax.spines[["top", "right"]].set_visible(False)'
assert len(ax.get_title("left") or ax.get_title()) >= 20, "Give it a takeaway title (20+ characters)."`,
        },
        hints: ["future = np.arange(24, 28) starts the dashed line at the last actual month so the two join up.", 'ax.plot(future, intercept + slope * future, linestyle="--", color="#2563EB")', 'ax.spines[["top", "right"]].set_visible(False)'],
      }),
    },
    {
      lang: "dax",
      title: "Present the forecast honestly",
      ex: mcq(
        "The owner asks: \"So we'll make exactly that much profit next quarter?\" What's the honest answer to put on the page?",
        ["Yes, the model is precise", "It's a trend estimate; show a range and how far off the model was on past months it hadn't seen (about a quarter, in the predictive analytics unit)", "No forecast should ever be shown", "Only if R² is 1"],
        1,
        "Forecasts earn trust when they come with their error. A range and a track record beat a single confident number.",
      ),
    },
  ],
  lab: [
    { text: "Download pedal-and-co.xlsx from the Dataset page. In Power BI Desktop: Get data → Excel workbook, tick every sheet except About, Load." },
    { text: "Model view: relate Sales[ProductKey] → Product[ProductKey], Sales[CustomerKey] → Customer[CustomerKey] and Sales[OrderDate] → Date[Date]. Mark Date as a date table." },
    { text: "Create a measures table (Enter data → one empty column, name it Measures) and add the four profit measures.", code: `${NR}\n${COGS}\n${GP}\n${GM}` },
    {
      text: "Add a Year slicer set to 2024 and a card with Net Revenue.",
      target: { label: "Net Revenue, 2024", dax: NR, measure: "Net Revenue", slicers: Y24, expect: 91565.8, format: "number", decimals: 0 },
    },
    {
      text: "Add a card with Gross Margin % (format it as a percentage).",
      target: { label: "Gross Margin %, 2024", dax: `${NR}\n${COGS}\n${GP}\n${GM}`, measure: "Gross Margin %", slicers: Y24, expect: 0.4653, format: "percent", decimals: 1 },
    },
    { text: "Build a matrix: Product[Category] on rows, Gross Profit and Profit YoY % as values. Bikes should lead.", code: `${GPPY}\nProfit YoY % = DIVIDE([Gross Profit] - [Gross Profit PY], [Gross Profit PY])` },
    {
      text: "Clear the slicer and check total Gross Profit for both years.",
      target: { label: "Gross Profit, all years", dax: `${NR}\n${COGS}\n${GP}`, measure: "Gross Profit", expect: 53207.45, format: "number", decimals: 0 },
    },
    {
      text: "Add a Python visual. Drag Sales[OrderID], Sales[OrderDate], Sales[Quantity], Sales[UnitPrice], Sales[Discount] and Product[UnitCost] into Values (OrderID stops Power BI merging identical rows), then paste the chart script from the last graded step, replacing the first lines with this:",
      code: 'import numpy as np\nimport pandas as pd\nimport matplotlib.pyplot as plt\nd = dataset.copy()\nd["OrderDate"] = pd.to_datetime(d["OrderDate"])\nd["Profit"] = d["Quantity"] * (d["UnitPrice"] * (1 - d["Discount"]) - d["UnitCost"])\nmonthly = d.groupby(d["OrderDate"].dt.to_period("M"))["Profit"].sum()\nt = np.arange(1, len(monthly) + 1)',
    },
    { text: "Title the page with the takeaway, align the visuals to a grid, and save as profitability.pbix." },
  ],
});

const inventory = buildProject({
  id: "inventory",
  title: "Inventory health review",
  question: "Why did we keep running out of bikes in 2024, and what should we change?",
  summary: "Measure stock-outs and stock value in DAX, score suppliers in Power Query, cost the rush orders in SQL, and chart supplier reliability in R.",
  outcome: "Stock-out and stock value measures, a supplier scorecard, the cost of expediting, and a supplier chart for an R visual.",
  tables: ["Inventory", "PurchaseOrders", "Product", "Date"],
  steps: [
    {
      lang: "dax",
      title: "The brief",
      ex: concept(
        "The brief",
        "Customers kept hearing \"out of stock\" in 2024. The owner wants to know **which products ran out, whether suppliers are to blame, and what the scramble cost**. The clues:\n\n- Inventory has a month-end snapshot per product, including DaysOutOfStock.\n- PurchaseOrders records each order's expected and received dates, and whether it was expedited (rushed at extra cost).",
        { analogy: "A detective's case board: the stock-outs are the crime, suppliers and reorder points are the suspects, and the rush orders are the receipts that show what it cost." },
      ),
    },
    {
      lang: "dax",
      title: "Where did we run out?",
      ex: code({
        prompt: "**Where did we run out?** Create **Days Out of Stock** = the sum of Inventory[DaysOutOfStock]. Shown by Product[Product] for 2024.",
        starter: "Days Out of Stock = ",
        solution: OOS,
        check: m(["Days Out of Stock"], ["Product[Product]"], Y24),
        hints: ["SUM(Inventory[DaysOutOfStock])"],
        explain: "Bikes dominate: their 2024 demand outgrew reorder points that were set for 2023.",
      }),
    },
    {
      lang: "m",
      title: "Supplier scorecard",
      ex: code({
        prompt: "**Supplier scorecard.** From PurchaseOrders, keep received orders, add **DelayDays** = days between ExpectedDate and ReceivedDate, then group by Supplier: **Orders** (count), **AvgDelay** (rounded to 1) and **OnTimePct** (share with DelayDays ≤ 0, rounded to 2).",
        starter: 'let\n    Source = PurchaseOrders,\n    Result = Table.Group(Source, {"Supplier"}, {{"Orders", each Table.RowCount(_), Int64.Type}})\nin\n    Result',
        solution:
          'let\n    Source = PurchaseOrders,\n    Received = Table.SelectRows(Source, each [ReceivedDate] <> null),\n    Delay = Table.AddColumn(Received, "DelayDays", each Duration.Days([ReceivedDate] - [ExpectedDate]), Int64.Type),\n    Result = Table.Group(Delay, {"Supplier"}, {\n        {"Orders", each Table.RowCount(_), Int64.Type},\n        {"AvgDelay", each Number.Round(List.Average([DelayDays]), 1), type number},\n        {"OnTimePct", each Number.Round(List.Count(List.Select([DelayDays], (x) => x <= 0)) / Table.RowCount(_), 2), type number}\n    })\nin\n    Result',
        check: { mustUse: ["Duration.Days", "Table.Group"] },
        hints: ["Table.SelectRows(Source, each [ReceivedDate] <> null)", 'Duration.Days([ReceivedDate] - [ExpectedDate])', "OnTimePct: List.Count(List.Select([DelayDays], (x) => x <= 0)) / Table.RowCount(_)"],
      }),
    },
    {
      lang: "sql",
      title: "What did rush orders cost?",
      ex: code({
        prompt: "**What did the scramble cost?** Expedited orders carry a 15% premium in UnitCost. For orders placed in 2024, return Supplier, **RushOrders** (count of expedited orders) and **Premium** = the extra paid, Units × UnitCost × 0.15 / 1.15, rounded to 2. Only suppliers with rush orders; order by Premium descending.",
        starter: "SELECT Supplier, COUNT(*) AS RushOrders\nFROM PurchaseOrders\nGROUP BY Supplier;",
        solution:
          "SELECT Supplier,\n  COUNT(*) AS RushOrders,\n  ROUND(SUM(Units * UnitCost * 0.15 / 1.15), 2) AS Premium\nFROM PurchaseOrders\nWHERE Expedited = 1 AND YEAR(OrderDate) = 2024\nGROUP BY Supplier\nORDER BY Premium DESC;",
        check: { mustUse: ["Expedited"] },
        hints: ["WHERE Expedited = 1 AND YEAR(OrderDate) = 2024", "The premium inside a price that's 1.15× normal is price × 0.15 / 1.15."],
      }),
    },
    {
      lang: "r",
      title: "Supplier reliability chart",
      ex: code({
        prompt: "**The supplier chart (R).** `ot` has each supplier's on-time share. Sort it ascending, colour the **worst** supplier orange `\"#C2410C\"` and the rest grey in `cols`, and draw a horizontal barplot with `par(las = 1, mar = c(3, 7, 3, 1))`.",
        starter: 'po <- dataset[!is.na(dataset$ReceivedDate), ]\npo$OnTime <- po$ReceivedDate <= po$ExpectedDate\not <- tapply(po$OnTime, po$Supplier, mean)\n\ncols <- "grey75"\nbarplot(ot)',
        solution:
          'po <- dataset[!is.na(dataset$ReceivedDate), ]\npo$OnTime <- po$ReceivedDate <= po$ExpectedDate\not <- sort(tapply(po$OnTime, po$Supplier, mean))\n\ncols <- ifelse(ot == min(ot), "#C2410C", "grey75")\npar(las = 1, mar = c(3, 7, 3, 1))\nbarplot(ot, horiz = TRUE, border = NA, col = cols, xlim = c(0, 1), main = "ThreadCo delivers on time least often")',
        check: {
          dataset: "PurchaseOrders",
          runOnly: true,
          mustUse: ["barplot", "horiz"],
          chartCheck: `.pbi_expect(!is.unsorted(ot), "Sort the shares ascending: ot <- sort(...)")
.pbi_expect(length(cols) == length(ot) && sum(cols == "#C2410C") == 1 && cols[which.min(ot)] == "#C2410C", 'Colour only the worst supplier orange: ifelse(ot == min(ot), "#C2410C", "grey75")')
.pbi_expect(par("las") == 1 && par("mar")[2] >= 6, "Set par(las = 1, mar = c(3, 7, 3, 1)) so the supplier names fit upright.")`,
        },
        hints: ["ot <- sort(tapply(po$OnTime, po$Supplier, mean))", 'cols <- ifelse(ot == min(ot), "#C2410C", "grey75")', "barplot(ot, horiz = TRUE, border = NA, col = cols)"],
      }),
    },
    {
      lang: "dax",
      title: "Recommend the fix",
      ex: mcq(
        "Bikes ran out repeatedly and their orders were often rushed. What's the first fix to propose?",
        ["Stop selling bikes", "Raise bike reorder points to match 2024 demand and lead times, and move volume away from the least reliable supplier", "Expedite every order", "Hold more Kickstands"],
        1,
        "Reorder points set for 2023 sales couldn't cover 2024 demand plus supplier delays. Fix the trigger, then the supplier.",
      ),
    },
  ],
  lab: [
    { text: "Load the workbook (all sheets except About). Relate Inventory[ProductKey] and PurchaseOrders[ProductKey] to Product, Inventory[SnapshotDate] and PurchaseOrders[OrderDate] to Date." },
    { text: "Add the inventory measures.", code: `${OOS}\n${VALUE}\n${RUSH}` },
    {
      text: "Year slicer = 2024. Card: Days Out of Stock.",
      target: { label: "Days Out of Stock, 2024", dax: OOS, measure: "Days Out of Stock", slicers: Y24, expect: 68, format: "number", decimals: 0 },
    },
    {
      text: "Card: Rush Orders (2024).",
      target: { label: "Rush Orders, 2024", dax: RUSH, measure: "Rush Orders", slicers: Y24, expect: 11, format: "number", decimals: 0 },
    },
    {
      text: "Card: Stock Value at the end of 2024.",
      target: { label: "Stock Value, end of 2024", dax: VALUE, measure: "Stock Value", slicers: Y24, expect: 5417, format: "number", decimals: 0 },
    },
    { text: "Bar chart: Days Out of Stock by Product, sorted descending. Add a table of the Power Query supplier scorecard (Home → Transform data → paste the query as a new blank query)." },
    { text: "Add an R visual with PurchaseOrders[PONumber], [Supplier], [ExpectedDate] and [ReceivedDate], and paste the supplier chart script. Convert the dates first: dataset$ReceivedDate <- as.Date(dataset$ReceivedDate); dataset$ExpectedDate <- as.Date(dataset$ExpectedDate)." },
  ],
});

const cash = buildProject({
  id: "cash",
  title: "Budget and cash runway review",
  question: "We made a profit in 2024, so why did cash nearly run out, and where did we overspend?",
  summary: "Budget variance and cash balances in DAX, a monthly cash-flow statement in Power Query, the danger months in SQL, and a 3-month cash projection in Python.",
  outcome: "Variance measures, a running cash balance with its low point, a monthly cash-flow table, the months below the safety line and a projection.",
  tables: ["Expenses", "Budget", "Account", "CashTransactions", "Date"],
  steps: [
    {
      lang: "dax",
      title: "The brief",
      ex: concept(
        "The brief",
        "Profit and cash are different things. Pedal & Co was profitable in 2024, yet the bank balance nearly hit zero in May. The owner wants a monthly review: **where we overspent against budget, how low cash went, and what the next three months look like.**",
        { analogy: "Profit is your salary; cash is your bank balance on the day the rent is due. A good salary doesn't help if the rent and a new sofa both leave the account before payday." },
      ),
    },
    {
      lang: "dax",
      title: "Budget variance",
      ex: code({
        prompt: "**Budget variance.** Actual and Budget are given. Add **Variance** (actual − budget) and **Variance %**. Shown by Account[Account] for 2024.",
        starter: `${ACT}\n${BUD}\nVariance = \nVariance % = `,
        solution: `${ACT}\n${BUD}\n${VAR}\n${VARP}`,
        check: m(["Actual", "Budget", "Variance", "Variance %"], ["Account[Account]"], Y24),
        hints: ["Variance = [Actual] - [Budget]", "Variance % = DIVIDE([Variance], [Budget])"],
      }),
    },
    {
      lang: "dax",
      title: "How low did cash go?",
      ex: code({
        prompt: "**How low did cash go?** Net Cash Flow and Cash Balance (running total) are given. Add **Lowest Month-End Balance** = the minimum Cash Balance over the months in context (MINX over Date[YearMonth]). Shown by Date[Year].",
        starter: `${NET}\n${BAL}\nLowest Month-End Balance = `,
        solution: `${NET}\n${BAL}\n${LOW}`,
        check: m(["Cash Balance", "Lowest Month-End Balance"], ["Date[Year]"], undefined, { mustUse: ["MINX"] }),
        hints: ["MINX(VALUES('Date'[YearMonth]), [Cash Balance])", "Each month's Cash Balance comes from context transition inside MINX."],
      }),
    },
    {
      lang: "m",
      title: "Monthly cash-flow statement",
      ex: code({
        prompt: "**Cash-flow statement.** From CashTransactions in 2024, add **Month** = the first day of each transaction's month (`Date.StartOfMonth`), group by Month and Activity summing Amount, then **pivot** Activity into columns.",
        starter: 'let\n    Source = CashTransactions,\n    Y2024 = Table.SelectRows(Source, each Date.Year([TxnDate]) = 2024),\n    Result = Y2024\nin\n    Result',
        solution:
          'let\n    Source = CashTransactions,\n    Y2024 = Table.SelectRows(Source, each Date.Year([TxnDate]) = 2024),\n    WithMonth = Table.AddColumn(Y2024, "Month", each Date.StartOfMonth([TxnDate]), type date),\n    Grouped = Table.Group(WithMonth, {"Month", "Activity"}, {{"Amount", each List.Sum([Amount]), type number}}),\n    Result = Table.Pivot(Grouped, List.Distinct(Grouped[Activity]), "Activity", "Amount", List.Sum)\nin\n    Result',
        check: { mustUse: ["Table.Pivot"] },
        hints: ['Table.AddColumn(Y2024, "Month", each Date.StartOfMonth([TxnDate]), type date)', 'Table.Group(WithMonth, {"Month", "Activity"}, {{"Amount", each List.Sum([Amount]), type number}})', 'Table.Pivot(Grouped, List.Distinct(Grouped[Activity]), "Activity", "Amount", List.Sum)'],
      }),
    },
    {
      lang: "sql",
      title: "Danger months",
      ex: code({
        prompt: "**Danger months.** Compute each month's closing balance (running total of all CashTransactions up to that month's end) and return 2024 months where it was **below 5,000**: Month and Balance rounded to 2, ordered by Month.",
        starter: "SELECT LEFT(TxnDate, 7) AS Month, SUM(Amount) AS Net\nFROM CashTransactions\nGROUP BY LEFT(TxnDate, 7)\nORDER BY Month;",
        solution:
          "WITH M AS (\n  SELECT LEFT(TxnDate, 7) AS Month, SUM(Amount) AS Net\n  FROM CashTransactions\n  GROUP BY LEFT(TxnDate, 7)\n),\nB AS (\n  SELECT Month, SUM(Net) OVER (ORDER BY Month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS Balance\n  FROM M\n)\nSELECT Month, ROUND(Balance, 2) AS Balance\nFROM B\nWHERE Balance < 5000 AND Month LIKE '2024%'\nORDER BY Month;",
        check: { mustUse: ["OVER"] },
        hints: ["First a CTE of monthly net cash.", "Running total: SUM(Net) OVER (ORDER BY Month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)", "Filter after the running total, in an outer query."],
      }),
    },
    {
      lang: "python",
      title: "Project the next three months",
      ex: code({
        prompt: "**Next three months.** `monthly` is net cash flow per month and `closing` the balance at the end of 2024. Project January–March 2025 by adding the **average monthly net flow of the second half of 2024** each month. Return **Month** and **ProjectedBalance** rounded to whole numbers.",
        starter: 'import numpy as np\nimport pandas as pd\nmonthly = dataset.groupby(dataset["TxnDate"].dt.to_period("M"))["Amount"].sum()\nclosing = monthly.sum()\n\nresult = pd.DataFrame({"Month": ["2025-01", "2025-02", "2025-03"], "ProjectedBalance": [closing] * 3})',
        solution:
          'import numpy as np\nimport pandas as pd\nmonthly = dataset.groupby(dataset["TxnDate"].dt.to_period("M"))["Amount"].sum()\nclosing = monthly.sum()\n\navg_h2 = monthly[monthly.index >= pd.Period("2024-07", freq="M")].mean()\nresult = pd.DataFrame({\n    "Month": ["2025-01", "2025-02", "2025-03"],\n    "ProjectedBalance": (closing + avg_h2 * np.arange(1, 4)).round(0),\n})',
        check: { dataset: "CashTransactions" },
        hints: ['monthly[monthly.index >= pd.Period("2024-07", freq="M")].mean()', "closing + avg_h2 * np.arange(1, 4)"],
      }),
    },
    {
      lang: "dax",
      title: "Choose the right visuals",
      ex: mcq(
        "Which pair of visuals best answers \"why did cash nearly run out while we were profitable?\"",
        ["A pie chart of expenses and a card with profit", "Cash Balance by month with the low point marked, next to monthly cash flow split into Operating, Investing and Financing", "A table of every transaction", "Revenue by product"],
        1,
        "The split shows that operations brought cash in while the shop fit-out (investing) and loan repayments (financing) took it out, all in the same few months.",
      ),
    },
  ],
  lab: [
    { text: "Load the workbook. Relate Expenses[Account] and Budget[Account] to Account[Account]; Expenses[ExpenseDate], Budget[MonthStart] and CashTransactions[TxnDate] to Date[Date]." },
    { text: "Add the budget and cash measures.", code: `${ACT}\n${BUD}\n${VAR}\n${VARP}\n${NET}\n${BAL}\n${LOW}` },
    {
      text: "Year slicer = 2024. Card: Variance (positive means overspent). Overall 2024 came in under budget, even though Marketing and Bank fees ran over: the matrix below shows where.",
      target: { label: "Variance, 2024", dax: `${ACT}\n${BUD}\n${VAR}`, measure: "Variance", slicers: Y24, expect: -2687.08, format: "number", decimals: 0 },
    },
    {
      text: "Card: Cash Balance at the end of 2024.",
      target: { label: "Cash Balance, end of 2024", dax: `${NET}\n${BAL}`, measure: "Cash Balance", slicers: Y24, expect: 10589.34, format: "number", decimals: 0 },
    },
    {
      text: "Card: Lowest Month-End Balance for 2024.",
      target: { label: "Lowest month-end balance, 2024", dax: `${NET}\n${BAL}\n${LOW}`, measure: "Lowest Month-End Balance", slicers: Y24, expect: 2167.19, format: "number", decimals: 0 },
    },
    { text: "Line chart: Cash Balance by Date[YearMonth], with a constant line at 5,000 (Analytics pane). Next to it, a stacked column chart of Net Cash Flow by month with CashTransactions[Activity] as the legend." },
    { text: "Matrix: Account on rows, Actual, Budget, Variance and Variance % as values, with conditional formatting on Variance (red when positive). Title the page with the takeaway." },
  ],
});

export const PROJECTS: Project[] = [profitability, inventory, cash];
