/**
 * DAX units 11–12: business metrics on the planning & finance tables
 * (Inventory, PurchaseOrders, Forecast, Expenses, Budget, Account, Invoices, CashTransactions).
 */
import { code, concept, fill, lesson, match, mcq, unit } from "./types";
import type { CheckSpec } from "@/lib/engines/types";

type Slicer = { column: string; values: (string | number | boolean)[] };
const by = (measures: string[], rows: string[], extra: Partial<CheckSpec> & { slicers?: Slicer[] } = {}): CheckSpec => {
  const { slicers, ...rest } = extra;
  return { dax: { mode: "measure", measures, rows, slicers }, ...rest };
};
const col = (column: string, extra: Partial<CheckSpec> = {}): CheckSpec => ({ dax: { mode: "column", column }, ...extra });
const Y24: Slicer[] = [{ column: "Date[Year]", values: [2024] }];

const NR = "Net Revenue = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice] * (1 - Sales[Discount]))";
const COGS = "COGS = SUMX(Sales, Sales[Quantity] * RELATED(Product[UnitCost]))";
const CLOSE = "Closing Units = CALCULATE(SUM(Inventory[ClosingUnits]), LASTDATE('Date'[Date]))";
const VALUE = "Stock Value = CALCULATE(SUMX(Inventory, Inventory[ClosingUnits] * Inventory[UnitCost]), LASTDATE('Date'[Date]))";
const AVGVAL = "Avg Stock Value = AVERAGEX(VALUES('Date'[YearMonth]), [Stock Value])";
const ACT = "Actual = SUM(Expenses[Amount])";
const BUD = "Budget = SUM(Budget[BudgetAmount])";
const GM = `${NR}\n${COGS}\nGross Margin % = DIVIDE([Net Revenue] - [COGS], [Net Revenue])`;
const OPENAR = "Open AR = CALCULATE(SUM(Invoices[Amount]), ISBLANK(Invoices[PaidDate]))";
const NET = "Net Cash Flow = SUM(CashTransactions[Amount])";
const BAL = "Cash Balance =\nCALCULATE(\n    [Net Cash Flow],\n    FILTER(ALL('Date'[Date]), 'Date'[Date] <= MAX('Date'[Date]))\n)";

export const daxBusinessUnits = [
  // ------------------------------------------------------------------ U11
  unit("Inventory & supply planning", "Stock balances, turnover, cover, suppliers and forecast accuracy.", [
    lesson("Stock is a balance, not a flow", [
      concept(
        "Meet the planning tables",
        "Pedal & Co now has planning data next to its sales:\n\n- **Inventory** — one row per product per month-end (`SnapshotDate`): opening, received, sold and closing units.\n- **PurchaseOrders** — every order placed with a supplier, when it was expected and when it arrived.\n- **Forecast** — the demand forecast for 2024, per product per month.\n\nAll three are related to Product and to the Date table, so the same slicers and rows work across sales and planning.",
        {
          analogy: "Sales is the till receipt roll; Inventory is the stock-room count you do on the last evening of each month; PurchaseOrders is the folder of supplier delivery notes.",
          tip: "Open Data model in the sidebar to see how every table connects.",
        },
      ),
      concept(
        "Semi-additive measures",
        "Units sold can be added across months — 10 in January plus 12 in February is 22. Stock on hand **can't**: 15 units at the end of January plus 14 at the end of February isn't 29 units. Stock is a **balance**: across time you take the *last* value, while across products you still add.\n\n`CALCULATE(SUM(Inventory[ClosingUnits]), LASTDATE('Date'[Date]))` does exactly that: it keeps only the last visible date, then sums the products.",
        {
          analogy: "Your bank balance. Monday's balance plus Tuesday's balance is a meaningless number — you read the balance on the last day of the statement.",
          code: "Closing Units =\nCALCULATE(\n    SUM(Inventory[ClosingUnits]),\n    LASTDATE('Date'[Date])\n)",
        },
      ),
      mcq(
        "A matrix shows SUM(Inventory[ClosingUnits]) by Year. What is the 2024 value?",
        ["The stock at the end of 2024", "Twelve month-end stock counts added together — about 12 times too high", "The average stock in 2024", "The units sold in 2024"],
        1,
        "There's one snapshot per month, so a plain SUM adds 12 balances together. Use LASTDATE (or CLOSINGBALANCEYEAR) to take the last one.",
      ),
      code({
        prompt: "Create **Closing Units** = units in stock at the end of the period. Shown by Date[Year] and Date[Quarter].",
        starter: "Closing Units = ",
        solution: CLOSE,
        check: by(["Closing Units"], ["Date[Year]", "Date[Quarter]"], { mustUse: ["LASTDATE"] }),
        hints: ["Wrap SUM(Inventory[ClosingUnits]) in CALCULATE with LASTDATE('Date'[Date])."],
      }),
      code({
        prompt: "Create **Stock Value** = closing units × Inventory[UnitCost] at the end of the period. Shown by Product[Category].",
        starter: "Stock Value = ",
        solution: VALUE,
        check: by(["Stock Value"], ["Product[Category]"]),
        hints: ["Use SUMX(Inventory, Inventory[ClosingUnits] * Inventory[UnitCost]) as the expression.", "Then keep only the last date: CALCULATE(…, LASTDATE('Date'[Date]))"],
      }),
      concept(
        "Shortcut: CLOSINGBALANCE…",
        "DAX has ready-made versions: `CLOSINGBALANCEMONTH`, `CLOSINGBALANCEQUARTER` and `CLOSINGBALANCEYEAR` return an expression on the last day of the month, quarter or year. `OPENINGBALANCEYEAR` returns it on the day *before* the year starts.",
        { code: "Year-end Units = CLOSINGBALANCEYEAR(SUM(Inventory[ClosingUnits]), 'Date'[Date])" },
      ),
      code({
        prompt: "Create **Year-end Units** with CLOSINGBALANCEYEAR. Shown by Date[Year] and Product[Category].",
        starter: "Year-end Units = ",
        solution: "Year-end Units = CLOSINGBALANCEYEAR(SUM(Inventory[ClosingUnits]), 'Date'[Date])",
        check: by(["Year-end Units"], ["Date[Year]", "Product[Category]"], { mustUse: ["CLOSINGBALANCEYEAR"] }),
        hints: ["CLOSINGBALANCEYEAR(expression, 'Date'[Date])"],
      }),
      match("Flow or balance? Match each number to how it adds up over time.", [
        ["Units sold", "Flow: add the months"],
        ["Stock on hand", "Balance: take the last date"],
        ["Cash in the bank", "Balance: take the last date"],
        ["Expenses", "Flow: add the months"],
      ]),
    ]),
    lesson("Turnover, cover and sell-through", [
      concept(
        "Inventory turnover",
        "**Turnover** = cost of goods sold ÷ average stock value. It says how many times the shelf was emptied and refilled in the period. **Days of inventory (DIO)** turns it into time: average stock ÷ COGS × 365 — how many days the stock you're holding would last.\n\nAverage stock is the average of the month-end values: `AVERAGEX(VALUES('Date'[YearMonth]), [Stock Value])`.",
        {
          analogy: "A bakery shelf. Bread that sells out and is restocked every morning turns 365 times a year and is always fresh. A shelf restocked twice a year is mostly dust — and money sitting still.",
          code: `${COGS}\n${VALUE}\n${AVGVAL}\nTurnover = DIVIDE([COGS], [Avg Stock Value])`,
        },
      ),
      code({
        prompt: "COGS and Stock Value are given. Add **Avg Stock Value** (average of month-end Stock Value) and **Turnover** = COGS ÷ Avg Stock Value. Shown by Product[Category] for 2024.",
        starter: `${COGS}\n${VALUE}\nAvg Stock Value = \nTurnover = `,
        solution: `${COGS}\n${VALUE}\n${AVGVAL}\nTurnover = DIVIDE([COGS], [Avg Stock Value])`,
        check: by(["Avg Stock Value", "Turnover"], ["Product[Category]"], { slicers: Y24, mustUse: ["AVERAGEX"] }),
        hints: ["AVERAGEX(VALUES('Date'[YearMonth]), [Stock Value]) — each month's value comes from context transition.", "Turnover = DIVIDE([COGS], [Avg Stock Value])"],
      }),
      code({
        prompt: "Add **Days of Inventory** = Avg Stock Value ÷ COGS × 365. Shown by Product[Product] for 2024. Which product would sit on the shelf longest?",
        starter: `${COGS}\n${VALUE}\n${AVGVAL}\nDays of Inventory = `,
        solution: `${COGS}\n${VALUE}\n${AVGVAL}\nDays of Inventory = DIVIDE([Avg Stock Value], [COGS]) * 365`,
        check: by(["Days of Inventory"], ["Product[Product]"], { slicers: Y24 }),
        hints: ["DIVIDE([Avg Stock Value], [COGS]) * 365"],
        explain: "Jacket holds about 180 days of stock, and Kickstand never sells at all — that's dead stock.",
      }),
      mcq(
        "Sell-through for 2024 = units sold ÷ units available. Why is SUM(Inventory[OpeningUnits]) the wrong 'available' figure?",
        ["Opening units are a balance — summing 12 openings counts the same stock many times", "OpeningUnits is text", "It ignores the Date table", "It's correct"],
        0,
        "Available = opening stock at the start of the year (one balance) + everything received during the year (a flow).",
      ),
      code({
        prompt: "Create **Sell-Through %** = sold ÷ (stock at the start of the year + units received). Use OPENINGBALANCEYEAR on Inventory[ClosingUnits] for the start. Shown by Product[Category] for 2024.",
        starter: "Sell-Through % =\nDIVIDE(\n    SUM(Inventory[SoldUnits]),\n    \n)",
        solution: "Sell-Through % =\nDIVIDE(\n    SUM(Inventory[SoldUnits]),\n    OPENINGBALANCEYEAR(SUM(Inventory[ClosingUnits]), 'Date'[Date]) + SUM(Inventory[ReceivedUnits])\n)",
        check: by(["Sell-Through %"], ["Product[Category]"], { slicers: Y24, mustUse: ["OPENINGBALANCEYEAR"] }),
        hints: ["Last year's closing is this year's opening: OPENINGBALANCEYEAR(SUM(Inventory[ClosingUnits]), 'Date'[Date])", "Add SUM(Inventory[ReceivedUnits])."],
      }),
      concept(
        "Days of cover",
        "**Days of cover** looks forward: how many days would today's stock last at the recent selling rate? Closing units ÷ average daily units sold over the last 90 days.",
        {
          analogy: "The fuel range on a car dashboard: litres left divided by how fast you've been burning them lately.",
          code: `${CLOSE}\nUnits L90D = CALCULATE(SUM(Sales[Quantity]), DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -90, DAY))\nDays of Cover = DIVIDE([Closing Units], [Units L90D] / 90)`,
        },
      ),
      code({
        prompt: "Create **Units L90D** (units sold in the 90 days up to the last visible date) and **Days of Cover**. Closing Units is given. Shown by Product[Product].",
        starter: `${CLOSE}\nUnits L90D = \nDays of Cover = `,
        solution: `${CLOSE}\nUnits L90D = CALCULATE(SUM(Sales[Quantity]), DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -90, DAY))\nDays of Cover = DIVIDE([Closing Units], [Units L90D] / 90)`,
        check: by(["Units L90D", "Days of Cover"], ["Product[Product]"], { mustUse: ["DATESINPERIOD"] }),
        hints: ["DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -90, DAY)", "Days of Cover = DIVIDE([Closing Units], [Units L90D] / 90)"],
        explain: "City Bike has about two weeks of cover while Helmet has four months — the stock is sitting in the wrong products.",
      }),
    ]),
    lesson("Suppliers and rush orders", [
      concept(
        "Lead time and on-time delivery",
        "Every purchase order has an **OrderDate**, an **ExpectedDate** (what the supplier promised) and a **ReceivedDate** (blank while it's still on the way). Lead time = days from order to receipt. On-time % = orders received on or before the promised date ÷ orders received.\n\nRows where `Expedited` is TRUE are same-day rush orders bought at a 15% premium when the shelf ran empty — leave them out of supplier performance.",
        {
          analogy: "A friend who texts 'five minutes away'. You learn who to trust by comparing what they promised with when they actually turned up.",
          code: "Avg Lead Days =\nAVERAGEX(\n    FILTER(PurchaseOrders, NOT ISBLANK(PurchaseOrders[ReceivedDate]) && NOT PurchaseOrders[Expedited]),\n    DATEDIFF(PurchaseOrders[OrderDate], PurchaseOrders[ReceivedDate], DAY)\n)",
        },
      ),
      code({
        prompt: "Create **Avg Lead Days** for received, non-expedited orders. Shown by PurchaseOrders[Supplier].",
        starter: "Avg Lead Days =\nAVERAGEX(\n    FILTER(PurchaseOrders, ),\n    \n)",
        solution: "Avg Lead Days =\nAVERAGEX(\n    FILTER(PurchaseOrders, NOT ISBLANK(PurchaseOrders[ReceivedDate]) && NOT PurchaseOrders[Expedited]),\n    DATEDIFF(PurchaseOrders[OrderDate], PurchaseOrders[ReceivedDate], DAY)\n)",
        check: by(["Avg Lead Days"], ["PurchaseOrders[Supplier]"]),
        hints: ["Filter: NOT ISBLANK(PurchaseOrders[ReceivedDate]) && NOT PurchaseOrders[Expedited]", "Expression: DATEDIFF(PurchaseOrders[OrderDate], PurchaseOrders[ReceivedDate], DAY)"],
      }),
      code({
        prompt: "Create **On-Time %** = received non-expedited orders that arrived on or before ExpectedDate ÷ all received non-expedited orders. Shown by PurchaseOrders[Supplier].",
        starter: "On-Time % =\nVAR Received = FILTER(PurchaseOrders, NOT ISBLANK(PurchaseOrders[ReceivedDate]) && NOT PurchaseOrders[Expedited])\nRETURN ",
        solution: "On-Time % =\nVAR Received = FILTER(PurchaseOrders, NOT ISBLANK(PurchaseOrders[ReceivedDate]) && NOT PurchaseOrders[Expedited])\nRETURN DIVIDE(\n    COUNTROWS(FILTER(Received, PurchaseOrders[ReceivedDate] <= PurchaseOrders[ExpectedDate])),\n    COUNTROWS(Received)\n)",
        check: by(["On-Time %"], ["PurchaseOrders[Supplier]"]),
        hints: ["A table variable can be filtered again: FILTER(Received, PurchaseOrders[ReceivedDate] <= PurchaseOrders[ExpectedDate])", "DIVIDE(COUNTROWS(on-time rows), COUNTROWS(Received))"],
        explain: "ThreadCo delivers on time only a fifth of the time — clothing needs a bigger safety stock or a new supplier.",
      }),
      code({
        prompt: "Create **Rush Premium** = extra paid on expedited orders: units × (PO UnitCost − the product's standard UnitCost). Shown by Date[Year].",
        starter: "Rush Premium = ",
        solution: "Rush Premium = SUMX(FILTER(PurchaseOrders, PurchaseOrders[Expedited]), PurchaseOrders[Units] * (PurchaseOrders[UnitCost] - RELATED(Product[UnitCost])))",
        check: by(["Rush Premium"], ["Date[Year]"], { mustUse: ["RELATED"] }),
        hints: ["Iterate FILTER(PurchaseOrders, PurchaseOrders[Expedited])", "The standard cost lives in Product: RELATED(Product[UnitCost])"],
        explain: "Almost all rush orders are in 2024 — the reorder points were set for 2023's much smaller volumes.",
      }),
      code({
        prompt: "Create **Stock-out Days** = total of Inventory[DaysOutOfStock]. Shown by Product[Category] and Date[Year].",
        starter: "Stock-out Days = ",
        solution: "Stock-out Days = SUM(Inventory[DaysOutOfStock])",
        check: by(["Stock-out Days"], ["Product[Category]", "Date[Year]"]),
        hints: ["DaysOutOfStock is a count of days in the month — a flow, so a plain SUM is right."],
      }),
      mcq(
        "Bikes run out often, and every rush order costs 15% extra. What's the most direct fix?",
        ["Raise the bikes' reorder point and order quantity to match 2024 demand", "Discount bikes", "Remove bikes from the forecast", "Order bikes from ThreadCo"],
        0,
        "The policy (reorder point 2, order 3) was sized for 2023. Demand quadrupled; the policy didn't.",
      ),
    ]),
    lesson("Forecast accuracy", [
      concept(
        "Bias and WAPE",
        "Two questions about a forecast:\n\n- **Bias %** = (forecast − actual) ÷ actual. Positive means you keep over-forecasting (too much stock, cash tied up); negative means under-forecasting (stock-outs).\n- **WAPE** (weighted absolute percentage error) = Σ|forecast − actual| ÷ Σ actual, measured at the grain you plan at — product × month. Errors in opposite directions can't cancel out.\n\nMAPE (the average of each month's % error) breaks when actual is 0 — a month with no sales gives an infinite error. WAPE doesn't.",
        {
          analogy: "Two weather forecasters. One always says 'rain' — biased. The other is right on average but wildly off each day — inaccurate. Bias tells you the direction you're wrong in; WAPE tells you how wrong.",
          code: "Units = SUM(Sales[Quantity])\nForecast Units = SUM(Forecast[ForecastUnits])\nBias % = DIVIDE([Forecast Units] - [Units], [Units])",
        },
      ),
      code({
        prompt: "Create **Units**, **Forecast Units** and **Bias %**. Shown by Product[Category] for 2024.",
        starter: "Units = SUM(Sales[Quantity])\nForecast Units = \nBias % = ",
        solution: "Units = SUM(Sales[Quantity])\nForecast Units = SUM(Forecast[ForecastUnits])\nBias % = DIVIDE([Forecast Units] - [Units], [Units])",
        check: by(["Forecast Units", "Bias %"], ["Product[Category]"], { slicers: Y24 }),
        hints: ["Forecast Units = SUM(Forecast[ForecastUnits])", "Bias % = DIVIDE([Forecast Units] - [Units], [Units])"],
        explain: "Bikes are over-forecast by about half — that's cash parked in bikes that don't sell as fast as planned.",
      }),
      code({
        prompt: "Create **WAPE**: iterate every product × month with CROSSJOIN(VALUES(Product[Product]), VALUES('Date'[YearMonth])), sum the absolute errors, divide by Units. Shown by Product[Category] for 2024.",
        starter: "Units = SUM(Sales[Quantity])\nForecast Units = SUM(Forecast[ForecastUnits])\nWAPE = ",
        solution: "Units = SUM(Sales[Quantity])\nForecast Units = SUM(Forecast[ForecastUnits])\nWAPE =\nDIVIDE(\n    SUMX(\n        CROSSJOIN(VALUES(Product[Product]), VALUES('Date'[YearMonth])),\n        ABS([Forecast Units] - [Units])\n    ),\n    [Units]\n)",
        check: by(["WAPE"], ["Product[Category]"], { slicers: Y24, mustUse: ["CROSSJOIN", "ABS"] }),
        hints: ["Each CROSSJOIN row becomes a filter (context transition), so [Units] and [Forecast Units] are per product per month.", "SUMX(CROSSJOIN(...), ABS([Forecast Units] - [Units]))"],
      }),
      mcq(
        "Why compute errors per product × month instead of ABS(total forecast − total actual)?",
        ["Over- and under-forecasts cancel out in the total and hide the error", "It's faster", "Totals can't be negative", "There's no difference"],
        0,
        "Accessories under-forecast and bikes over-forecast; at the total they partly offset. WAPE at the planning grain shows the real error.",
      ),
      fill("Complete the bias rule of thumb.", "Bias above 0 → you ___-forecast → too much ___", ["over", ["stock", "inventory"]], "Persistent over-forecasting builds inventory and ties up cash.", ["over", "under", "stock", "sales"]),
    ]),
  ]),

  // ------------------------------------------------------------------ U12
  unit("Expenses, budget & cash flow", "Budget variance, the profit ladder, receivables and the cash balance.", [
    lesson("Budget vs actual", [
      concept(
        "Two facts, shared dimensions",
        "**Expenses** holds every bill (one row per transaction). **Budget** holds one planned amount per account per month. They're at different grains, but both are related to the **Account** and **Date** dimensions. Put Account[Account] or 'Date' columns on rows and both measures respond.\n\nIf you used Expenses[Account] on rows instead, only Expenses would be filtered — Budget would show its grand total on every row.",
        {
          analogy: "Envelope budgeting at home: each envelope (account) has a monthly amount written on it (Budget), and you drop receipts (Expenses) into it. You compare envelope by envelope, month by month.",
          code: `${ACT}\n${BUD}\nVariance = [Actual] - [Budget]\nVariance % = DIVIDE([Variance], [Budget])`,
        },
      ),
      code({
        prompt: "Create **Actual**, **Budget**, **Variance** (actual − budget) and **Variance %**. Shown by Account[Account] for 2024.",
        starter: `${ACT}\nBudget = \nVariance = \nVariance % = `,
        solution: `${ACT}\n${BUD}\nVariance = [Actual] - [Budget]\nVariance % = DIVIDE([Variance], [Budget])`,
        check: by(["Actual", "Budget", "Variance", "Variance %"], ["Account[Account]"], { slicers: Y24 }),
        hints: ["Budget = SUM(Budget[BudgetAmount])", "Variance % = DIVIDE([Variance], [Budget])"],
      }),
      code({
        prompt: "Same measures, now by Date[YearMonth] for 2024 with an Account slicer on Marketing. Which month blew the budget?",
        starter: `${ACT}\n${BUD}\nVariance % = `,
        solution: `${ACT}\n${BUD}\nVariance % = DIVIDE([Actual] - [Budget], [Budget])`,
        check: by(["Actual", "Budget", "Variance %"], ["Date[YearMonth]"], { slicers: [...Y24, { column: "Account[Account]", values: ["Marketing"] }] }),
        hints: ["DIVIDE([Actual] - [Budget], [Budget])"],
        explain: "November's Black Friday push spent nearly four times the monthly marketing budget.",
      }),
      mcq(
        "Salaries are under budget in January and February 2024. What's the likely business reason?",
        ["The new hire started later than planned", "Salaries were cut", "The budget is wrong", "Payroll failed"],
        0,
        "Budget assumed the new salary from January; actual payroll steps up in March. Variances are questions to ask, not just numbers.",
      ),
      code({
        prompt: "Create **Actual YTD**, **Budget YTD** and **YTD Variance** with TOTALYTD. Shown by Date[YearMonth] for 2024.",
        starter: `${ACT}\n${BUD}\nActual YTD = \nBudget YTD = \nYTD Variance = `,
        solution: `${ACT}\n${BUD}\nActual YTD = TOTALYTD([Actual], 'Date'[Date])\nBudget YTD = TOTALYTD([Budget], 'Date'[Date])\nYTD Variance = [Actual YTD] - [Budget YTD]`,
        check: by(["Actual YTD", "Budget YTD", "YTD Variance"], ["Date[YearMonth]"], { slicers: Y24 }),
        hints: ["TOTALYTD([Actual], 'Date'[Date])"],
      }),
    ]),
    lesson("From gross profit to operating profit", [
      concept(
        "The profit ladder",
        "Each step down the ladder subtracts a layer of cost:\n\n- **Net revenue** — what customers paid, after discounts\n- − **COGS** (cost of the goods sold) = **Gross profit**\n- − **Operating expenses** (rent, salaries, marketing…) = **Operating profit**\n\nMargins divide each step by net revenue, so years of different sizes can be compared.",
        {
          analogy: "A lemonade stand. Lemons and sugar are COGS; the stall rental and your little brother's wages are opex. Selling more cups raises gross profit; only cups beyond the fixed costs make the stand profitable.",
          code: `${GM}\nOperating Profit = [Net Revenue] - [COGS] - SUM(Expenses[Amount])`,
        },
      ),
      code({
        prompt: "Create **Net Revenue**, **COGS** and **Gross Margin %**. Shown by Date[Year].",
        starter: `${NR}\n${COGS}\nGross Margin % = `,
        solution: GM,
        check: by(["Net Revenue", "Gross Margin %"], ["Date[Year]"]),
        hints: ["DIVIDE([Net Revenue] - [COGS], [Net Revenue])"],
      }),
      code({
        prompt: "Add **Opex** = SUM(Expenses[Amount]) and **Operating Profit** = Net Revenue − COGS − Opex. Shown by Date[Year] and Date[Quarter].",
        starter: `${NR}\n${COGS}\nOpex = \nOperating Profit = `,
        solution: `${NR}\n${COGS}\nOpex = SUM(Expenses[Amount])\nOperating Profit = [Net Revenue] - [COGS] - [Opex]`,
        check: by(["Opex", "Operating Profit"], ["Date[Year]", "Date[Quarter]"]),
        hints: ["Operating Profit = [Net Revenue] - [COGS] - [Opex]"],
        explain: "2023 lost money every quarter; 2024 is profitable in every quarter as revenue quadruples.",
      }),
      code({
        prompt: "Create **Opex % of Revenue** = Opex ÷ Net Revenue. Shown by Date[Year].",
        starter: `${NR}\nOpex = SUM(Expenses[Amount])\nOpex % of Revenue = `,
        solution: `${NR}\nOpex = SUM(Expenses[Amount])\nOpex % of Revenue = DIVIDE([Opex], [Net Revenue])`,
        check: by(["Opex % of Revenue"], ["Date[Year]"]),
        hints: ["DIVIDE([Opex], [Net Revenue])"],
      }),
      concept(
        "Fixed costs and break-even",
        "Fixed costs (rent, salaries, software) don't move with sales; variable costs (logistics, card fees, marketing) do. **Break-even revenue** = fixed costs ÷ gross margin % — the sales needed before the business makes its first rupee of operating profit. Account[CostType] marks each account Fixed or Variable.",
        {
          analogy: "A gym membership: the monthly fee is fixed whether you go once or thirty times. Break-even is how many visits make it cheaper than paying per visit.",
          code: `${GM}\nFixed Costs = CALCULATE(SUM(Expenses[Amount]), Account[CostType] = "Fixed")\nBreak-even Revenue = DIVIDE([Fixed Costs], [Gross Margin %])`,
        },
      ),
      code({
        prompt: "Create **Fixed Costs** (Expenses for accounts whose CostType is \"Fixed\") and **Break-even Revenue**. Shown by Date[Year].",
        starter: `${GM}\nFixed Costs = \nBreak-even Revenue = `,
        solution: `${GM}\nFixed Costs = CALCULATE(SUM(Expenses[Amount]), Account[CostType] = "Fixed")\nBreak-even Revenue = DIVIDE([Fixed Costs], [Gross Margin %])`,
        check: by(["Fixed Costs", "Break-even Revenue"], ["Date[Year]"]),
        hints: ['Filter through the dimension: Account[CostType] = "Fixed"', "DIVIDE([Fixed Costs], [Gross Margin %])"],
        explain: "In 2023 revenue was far below break-even; in 2024 it cleared it comfortably.",
      }),
    ]),
    lesson("Receivables: who owes us money", [
      concept(
        "Accounts receivable and aging",
        "Card customers pay on the spot. Corporate customers get **Net 30** terms: an invoice is due 30 days after it's issued. **Accounts receivable (AR)** is everything invoiced but not yet paid — rows of Invoices with a blank PaidDate.\n\nAn **aging report** groups open invoices by how overdue they are (1–30, 31–60, 61–90, 90+ days) as of a date — here 31 December 2024. The older a debt, the less likely it's ever paid.",
        {
          analogy: "Lending money to friends. The friend who borrowed last week will probably pay you back; the one who borrowed in March and stopped replying is a different story.",
          code: "Invoices[Days Overdue] =\nIF(\n    ISBLANK(Invoices[PaidDate]) && Invoices[DueDate] < DATE(2024, 12, 31),\n    DATEDIFF(Invoices[DueDate], DATE(2024, 12, 31), DAY)\n)",
        },
      ),
      code({
        prompt: "Add a calculated column **Invoices[Days Overdue]**: for unpaid invoices whose DueDate is before 31 Dec 2024, the days from DueDate to that date; otherwise blank.",
        starter: "Invoices[Days Overdue] = ",
        solution: "Invoices[Days Overdue] =\nIF(\n    ISBLANK(Invoices[PaidDate]) && Invoices[DueDate] < DATE(2024, 12, 31),\n    DATEDIFF(Invoices[DueDate], DATE(2024, 12, 31), DAY)\n)",
        check: col("Invoices[Days Overdue]"),
        hints: ["Leave out the third argument of IF to return BLANK.", "DATEDIFF(Invoices[DueDate], DATE(2024, 12, 31), DAY)"],
      }),
      code({
        prompt: 'Add the column **Invoices[Aging Bucket]**: "Paid", "Not due", "1-30", "31-60", "61-90" or "90+" (days past due on 31 Dec 2024), and the measure **Open AR**. Shown by Invoices[Aging Bucket].',
        starter: `Invoices[Aging Bucket] =\nVAR Overdue = DATEDIFF(Invoices[DueDate], DATE(2024, 12, 31), DAY)\nRETURN SWITCH(TRUE(),\n    NOT ISBLANK(Invoices[PaidDate]), "Paid",\n    \n)\n${OPENAR}`,
        solution: `Invoices[Aging Bucket] =\nVAR Overdue = DATEDIFF(Invoices[DueDate], DATE(2024, 12, 31), DAY)\nRETURN SWITCH(TRUE(),\n    NOT ISBLANK(Invoices[PaidDate]), "Paid",\n    Overdue <= 0, "Not due",\n    Overdue <= 30, "1-30",\n    Overdue <= 60, "31-60",\n    Overdue <= 90, "61-90",\n    "90+"\n)\n${OPENAR}`,
        check: by(["Open AR"], ["Invoices[Aging Bucket]"]),
        hints: ["Test the buckets from the smallest overdue up: Overdue <= 0, then <= 30, <= 60, <= 90, else \"90+\".", "Paid invoices have no Open AR, so the Paid row disappears from the visual."],
      }),
      code({
        prompt: "Create **Avg Days to Pay** = average days from InvoiceDate to PaidDate for paid Net 30 invoices. Shown by Customer[Customer].",
        starter: "Avg Days to Pay = ",
        solution: 'Avg Days to Pay =\nAVERAGEX(\n    FILTER(Invoices, Invoices[Terms] = "Net 30" && NOT ISBLANK(Invoices[PaidDate])),\n    DATEDIFF(Invoices[InvoiceDate], Invoices[PaidDate], DAY)\n)',
        check: by(["Avg Days to Pay"], ["Customer[Customer]"]),
        hints: ['FILTER(Invoices, Invoices[Terms] = "Net 30" && NOT ISBLANK(Invoices[PaidDate]))'],
        explain: "Lena Fischer takes over 70 days on 30-day terms — and holds most of the overdue balance.",
      }),
      concept(
        "DSO",
        "**Days sales outstanding** = open AR ÷ recent revenue × days in the period. It says how many days of sales are still waiting to be collected. With 90 days of revenue: DSO = Open AR ÷ revenue of the last 90 days × 90.",
        { code: `${NR}\n${OPENAR}\nDSO = DIVIDE([Open AR], CALCULATE([Net Revenue], DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -90, DAY))) * 90` },
      ),
      code({
        prompt: "Create **DSO** as a card (no rows): Open AR ÷ net revenue of the last 90 days × 90.",
        starter: `${NR}\n${OPENAR}\nDSO = `,
        solution: `${NR}\n${OPENAR}\nDSO = DIVIDE([Open AR], CALCULATE([Net Revenue], DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -90, DAY))) * 90`,
        check: by(["DSO"], []),
        hints: ["CALCULATE([Net Revenue], DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -90, DAY))"],
      }),
    ]),
    lesson("The cash balance", [
      concept(
        "Profit is not cash",
        "**CashTransactions** is the bank ledger: + for money in, − for money out. Each row has an **Activity**: *Operating* (customers, suppliers, expenses), *Investing* (equipment) or *Financing* (loans). A cash flow statement is just the ledger summed by activity.\n\nProfit counts a sale when it's made and a cost when it's incurred. Cash counts them when money actually moves — after credit terms, stock purchases, equipment and loan repayments.",
        {
          analogy: "Profit is the scoreboard; cash is the fuel gauge. You can be winning the match and still run out of fuel before the final whistle.",
          code: NET,
        },
      ),
      code({
        prompt: "Create **Net Cash Flow** = SUM(CashTransactions[Amount]). Shown by CashTransactions[Activity] for 2024.",
        starter: "Net Cash Flow = ",
        solution: NET,
        check: by(["Net Cash Flow"], ["CashTransactions[Activity]"], { slicers: Y24 }),
        hints: ["A plain SUM of the signed amounts."],
      }),
      mcq(
        "2024 operating profit is about 9.7k, but the bank balance rose only about 2k. Where did the rest go?",
        ["Loan repayments (financing) and the shop fit-out (investing)", "Taxes", "Discounts", "It's a data error"],
        0,
        "Financing −6.6k and investing −6k, plus working capital: more stock and customers who pay late.",
      ),
      concept(
        "A running balance",
        "The balance on any date is the sum of every transaction up to that date. Remove the date filter and keep dates up to the last visible one: `FILTER(ALL('Date'[Date]), 'Date'[Date] <= MAX('Date'[Date]))`.",
        { analogy: "The water level in a tank: every inflow and outflow since the tank was installed, added up to today.", code: `${NET}\n${BAL}` },
      ),
      code({
        prompt: "Create **Cash Balance** (running total of Net Cash Flow). Shown by Date[YearMonth] for 2024.",
        starter: `${NET}\nCash Balance = `,
        solution: `${NET}\n${BAL}`,
        check: by(["Cash Balance"], ["Date[YearMonth]"], { slicers: Y24, mustUse: ["ALL"] }),
        hints: ["CALCULATE([Net Cash Flow], FILTER(ALL('Date'[Date]), 'Date'[Date] <= MAX('Date'[Date])))"],
        explain: "Cash falls to about 2k at the end of May 2024, right after the shop fit-out — the lowest point of the year.",
      }),
      code({
        prompt: "Create **Lowest Month-end Cash** = the smallest month-end Cash Balance in the period (MINX over months). Shown by Date[Year].",
        starter: `${NET}\n${BAL}\nLowest Month-end Cash = `,
        solution: `${NET}\n${BAL}\nLowest Month-end Cash = MINX(VALUES('Date'[YearMonth]), [Cash Balance])`,
        check: by(["Lowest Month-end Cash"], ["Date[Year]"], { mustUse: ["MINX"] }),
        hints: ["MINX(VALUES('Date'[YearMonth]), [Cash Balance])"],
      }),
      code({
        prompt: "Create **Cash In** (positive amounts) and **Cash Out** (negative amounts). Shown by Date[Quarter] for 2024.",
        starter: "Cash In = \nCash Out = ",
        solution: "Cash In = CALCULATE(SUM(CashTransactions[Amount]), CashTransactions[Amount] > 0)\nCash Out = CALCULATE(SUM(CashTransactions[Amount]), CashTransactions[Amount] < 0)",
        check: by(["Cash In", "Cash Out"], ["Date[Quarter]"], { slicers: Y24 }),
        hints: ["CALCULATE(SUM(CashTransactions[Amount]), CashTransactions[Amount] > 0)"],
      }),
      concept(
        "The cash conversion cycle",
        "**Cash conversion cycle (CCC)** = DIO + DSO − DPO: days money is stuck in stock, plus days waiting for customers, minus days you take to pay suppliers (**DPO**). A shorter cycle means growth needs less cash.",
        { analogy: "A relay race for your money: it runs through the stock room (DIO) and the customer's pocket (DSO) before it comes back, but suppliers lend you a head start (DPO)." },
      ),
      mcq("DIO is 55 days, DSO is 10 days and DPO is 30 days. What is the cash conversion cycle?", ["35 days", "95 days", "75 days", "15 days"], 0, "55 + 10 − 30 = 35 days between paying suppliers and collecting from customers."),
    ]),
  ]),
];
