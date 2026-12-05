import { arrange, code, concept, fill, lesson, mcq, unit } from "./types";

export const mBusinessUnits = [
  unit("Planning & finance data prep", "Shape inventory, purchase orders, expenses, budgets, invoices and cash for analysis.", [
    lesson("Inventory and supplier reports", [
      concept(
        "Prepare planning data at the source",
        "The planning tables (Inventory, PurchaseOrders, Forecast, Expenses, Budget, Invoices, CashTransactions) are available by name, just like Sales. In real projects they arrive from an ERP or spreadsheets, and Power Query is where you filter, enrich and summarise them before they reach the model.",
        { analogy: "A chef's mise en place: wash, chop and portion the ingredients before service, so the dish (the report) comes together in seconds." },
      ),
      code({
        prompt: "Year-end stock value by category: keep Inventory rows for 31 Dec 2024, add **StockValue** = ClosingUnits × UnitCost, bring in Product's Category, and group by Category with the summed **StockValue**.",
        starter: "let\n    Source = Inventory,\n    YearEnd = ,\n    Valued = ,\n    Merged = Table.NestedJoin(Valued, {\"ProductKey\"}, Product, {\"ProductKey\"}, \"P\", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, \"P\", {\"Category\"}),\n    Grouped = \nin\n    Grouped",
        solution: 'let\n    Source = Inventory,\n    YearEnd = Table.SelectRows(Source, each [SnapshotDate] = #date(2024, 12, 31)),\n    Valued = Table.AddColumn(YearEnd, "StockValue", each [ClosingUnits] * [UnitCost], type number),\n    Merged = Table.NestedJoin(Valued, {"ProductKey"}, Product, {"ProductKey"}, "P", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, "P", {"Category"}),\n    Grouped = Table.Group(Expanded, {"Category"}, {{"StockValue", each List.Sum([StockValue]), type number}})\nin\n    Grouped',
        hints: ["Dates are written #date(2024, 12, 31).", 'Group: Table.Group(Expanded, {"Category"}, {{"StockValue", each List.Sum([StockValue]), type number}})'],
      }),
      code({
        prompt: "Reorder alert: from the 31 Dec 2024 snapshot, keep products whose ClosingUnits is at or below their ReorderPoint, add the product name, and return Product, ClosingUnits and ReorderPoint.",
        starter: "let\n    Source = Inventory,\n    YearEnd = Table.SelectRows(Source, each [SnapshotDate] = #date(2024, 12, 31)),\n    Low = ,\n    Merged = ,\n    Expanded = ,\n    Result = \nin\n    Result",
        solution: 'let\n    Source = Inventory,\n    YearEnd = Table.SelectRows(Source, each [SnapshotDate] = #date(2024, 12, 31)),\n    Low = Table.SelectRows(YearEnd, each [ClosingUnits] <= [ReorderPoint]),\n    Merged = Table.NestedJoin(Low, {"ProductKey"}, Product, {"ProductKey"}, "P", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, "P", {"Product"}),\n    Result = Table.SelectColumns(Expanded, {"Product", "ClosingUnits", "ReorderPoint"})\nin\n    Result',
        hints: ["each [ClosingUnits] <= [ReorderPoint]", "Merge with Product, expand Product, then Table.SelectColumns."],
        explain: "All three bikes start 2025 at or below their reorder point.",
      }),
      concept(
        "Lead time from two dates",
        "Subtracting two dates gives a **duration**; `Duration.Days(...)` turns it into a number. Comparing `[ReceivedDate] > [ExpectedDate]` gives true/false — a late flag.",
        { code: 'Table.AddColumn(Source, "LeadDays", each Duration.Days([ReceivedDate] - [OrderDate]), Int64.Type)' },
      ),
      code({
        prompt: "Supplier scorecard from PurchaseOrders: keep received, non-expedited orders; add **LeadDays** and a **Late** flag; group by Supplier into **Orders** (row count), **Avg Lead Days** (average LeadDays) and **Late Orders** (count of late ones).",
        starter: "let\n    Source = PurchaseOrders,\n    Received = Table.SelectRows(Source, each [ReceivedDate] <> null and not [Expedited]),\n    WithLead = ,\n    WithLate = ,\n    Scorecard = \nin\n    Scorecard",
        solution: 'let\n    Source = PurchaseOrders,\n    Received = Table.SelectRows(Source, each [ReceivedDate] <> null and not [Expedited]),\n    WithLead = Table.AddColumn(Received, "LeadDays", each Duration.Days([ReceivedDate] - [OrderDate]), Int64.Type),\n    WithLate = Table.AddColumn(WithLead, "Late", each [ReceivedDate] > [ExpectedDate], type logical),\n    Scorecard = Table.Group(WithLate, {"Supplier"}, {\n        {"Orders", each Table.RowCount(_), Int64.Type},\n        {"Avg Lead Days", each List.Average([LeadDays]), type number},\n        {"Late Orders", each List.Count(List.Select([Late], each _)), Int64.Type}\n    })\nin\n    Scorecard',
        check: { mustUse: ["Duration.Days"] },
        hints: ["Late Orders: each List.Count(List.Select([Late], each _)) — keep the true values, then count them.", "Three aggregations in one Table.Group list."],
      }),
      mcq(
        "Every Inventory row satisfies Opening + Received − Sold = Closing. What should one month's ClosingUnits equal?",
        ["The next month's OpeningUnits", "The next month's ReceivedUnits", "The ReorderPoint", "Nothing in particular"],
        0,
        "Balances chain together. Checking that closing = next opening is a quick way to catch a missing month in a real export.",
      ),
    ]),
    lesson("Budget vs actual in Power Query", [
      concept(
        "Match the grain before you merge",
        "Expenses are individual bills; Budget is one number per account per month. To compare them row by row, first **aggregate expenses to the same grain** — month and account — then merge on both keys.",
        { analogy: "Comparing your weekly grocery receipts with a monthly food budget: add up the month's receipts first, then hold them against the budget line." },
      ),
      code({
        prompt: "Monthly actuals for 2024: keep 2024 expenses, add **MonthStart** (Date.StartOfMonth of ExpenseDate), and group by MonthStart and Account into **Actual** (sum of Amount).",
        starter: "let\n    Source = Expenses,\n    Y2024 = ,\n    WithMonth = ,\n    Actuals = \nin\n    Actuals",
        solution: 'let\n    Source = Expenses,\n    Y2024 = Table.SelectRows(Source, each Date.Year([ExpenseDate]) = 2024),\n    WithMonth = Table.AddColumn(Y2024, "MonthStart", each Date.StartOfMonth([ExpenseDate]), type date),\n    Actuals = Table.Group(WithMonth, {"MonthStart", "Account"}, {{"Actual", each List.Sum([Amount]), type number}})\nin\n    Actuals',
        check: { mustUse: ["Date.StartOfMonth"] },
        hints: ["Date.Year([ExpenseDate]) = 2024", 'Group by two keys: {"MonthStart", "Account"}'],
      }),
      code({
        prompt: "Continue: merge the actuals with Budget on MonthStart **and** Account, expand BudgetAmount, add **Variance** = Actual − BudgetAmount, keep Marketing only, sorted by MonthStart.",
        starter: 'let\n    Source = Expenses,\n    Y2024 = Table.SelectRows(Source, each Date.Year([ExpenseDate]) = 2024),\n    WithMonth = Table.AddColumn(Y2024, "MonthStart", each Date.StartOfMonth([ExpenseDate]), type date),\n    Actuals = Table.Group(WithMonth, {"MonthStart", "Account"}, {{"Actual", each List.Sum([Amount]), type number}}),\n    Merged = ,\n    Expanded = ,\n    WithVariance = ,\n    Marketing = ,\n    Sorted = \nin\n    Sorted',
        solution: 'let\n    Source = Expenses,\n    Y2024 = Table.SelectRows(Source, each Date.Year([ExpenseDate]) = 2024),\n    WithMonth = Table.AddColumn(Y2024, "MonthStart", each Date.StartOfMonth([ExpenseDate]), type date),\n    Actuals = Table.Group(WithMonth, {"MonthStart", "Account"}, {{"Actual", each List.Sum([Amount]), type number}}),\n    Merged = Table.NestedJoin(Actuals, {"MonthStart", "Account"}, Budget, {"MonthStart", "Account"}, "B", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, "B", {"BudgetAmount"}),\n    WithVariance = Table.AddColumn(Expanded, "Variance", each [Actual] - [BudgetAmount], type number),\n    Marketing = Table.SelectRows(WithVariance, each [Account] = "Marketing"),\n    Sorted = Table.Sort(Marketing, {{"MonthStart", Order.Ascending}})\nin\n    Sorted',
        hints: ['Two-key merge: Table.NestedJoin(Actuals, {"MonthStart", "Account"}, Budget, {"MonthStart", "Account"}, "B", JoinKind.LeftOuter)'],
        explain: "November is almost 850 over budget — the Black Friday campaign.",
      }),
      concept(
        "Catching duplicate entries",
        "A bill keyed in twice inflates costs silently. Group by the fields that should be unique together — date, vendor and amount — count the rows, and keep groups with more than one.",
        { analogy: "Two identical receipts in your expense claim: same shop, same day, same total. Probably one purchase, filed twice." },
      ),
      code({
        prompt: "Find duplicate expenses: group Expenses by ExpenseDate, Vendor and Amount with **Entries** = row count, and keep groups with more than one entry.",
        starter: "let\n    Source = Expenses,\n    Grouped = ,\n    Duplicates = \nin\n    Duplicates",
        solution: 'let\n    Source = Expenses,\n    Grouped = Table.Group(Source, {"ExpenseDate", "Vendor", "Amount"}, {{"Entries", each Table.RowCount(_), Int64.Type}}),\n    Duplicates = Table.SelectRows(Grouped, each [Entries] > 1)\nin\n    Duplicates',
        hints: ["Table.RowCount(_) counts each group's rows."],
      }),
    ]),
    lesson("Receivables and cash in Power Query", [
      code({
        prompt: 'AR aging: keep unpaid invoices (PaidDate is null), add **DaysOverdue** = days from DueDate to 31 Dec 2024, add **Bucket** ("Not due" ≤ 0, "1-30", "31-60", "61-90", else "90+"), and group by Bucket into **Open AR** (sum of Amount) and **Invoices** (count).',
        starter: "let\n    Source = Invoices,\n    Open = ,\n    WithDays = ,\n    WithBucket = ,\n    Aging = \nin\n    Aging",
        solution: 'let\n    Source = Invoices,\n    Open = Table.SelectRows(Source, each [PaidDate] = null),\n    WithDays = Table.AddColumn(Open, "DaysOverdue", each Duration.Days(#date(2024, 12, 31) - [DueDate]), Int64.Type),\n    WithBucket = Table.AddColumn(WithDays, "Bucket", each\n        if [DaysOverdue] <= 0 then "Not due"\n        else if [DaysOverdue] <= 30 then "1-30"\n        else if [DaysOverdue] <= 60 then "31-60"\n        else if [DaysOverdue] <= 90 then "61-90"\n        else "90+", type text),\n    Aging = Table.Group(WithBucket, {"Bucket"}, {{"Open AR", each List.Sum([Amount]), type number}, {"Invoices", each Table.RowCount(_), Int64.Type}})\nin\n    Aging',
        hints: ["each [PaidDate] = null", "Duration.Days(#date(2024, 12, 31) - [DueDate])", "Chain if … then … else if … for the buckets."],
      }),
      concept(
        "Running totals in M",
        "M has no built-in running sum. A common pattern: sort, add an index, then for each row sum the first *index + 1* values of the column with `List.Sum(List.FirstN(Table[Net], [Index] + 1))`.",
        {
          analogy: "Filling a jar with coins month by month: the amount in the jar after each month is every deposit so far added together.",
          code: 'Indexed = Table.AddIndexColumn(Sorted, "Index", 0, 1),\nBalance = Table.AddColumn(Indexed, "Balance", each List.Sum(List.FirstN(Indexed[Net], [Index] + 1)), type number)',
        },
      ),
      code({
        prompt: "Month-end cash balance: add **MonthStart** to CashTransactions, group by it into **Net** (sum of Amount), sort by month, add a running **Balance**, and remove the helper Index column.",
        starter: 'let\n    Source = CashTransactions,\n    WithMonth = Table.AddColumn(Source, "MonthStart", each Date.StartOfMonth([TxnDate]), type date),\n    Monthly = ,\n    Sorted = ,\n    Indexed = ,\n    Balance = ,\n    Result = \nin\n    Result',
        solution: 'let\n    Source = CashTransactions,\n    WithMonth = Table.AddColumn(Source, "MonthStart", each Date.StartOfMonth([TxnDate]), type date),\n    Monthly = Table.Group(WithMonth, {"MonthStart"}, {{"Net", each List.Sum([Amount]), type number}}),\n    Sorted = Table.Sort(Monthly, {{"MonthStart", Order.Ascending}}),\n    Indexed = Table.AddIndexColumn(Sorted, "Index", 0, 1),\n    Balance = Table.AddColumn(Indexed, "Balance", each List.Sum(List.FirstN(Indexed[Net], [Index] + 1)), type number),\n    Result = Table.RemoveColumns(Balance, {"Index"})\nin\n    Result',
        check: { mustUse: ["List.FirstN"] },
        hints: ['Table.AddIndexColumn(Sorted, "Index", 0, 1)', "each List.Sum(List.FirstN(Indexed[Net], [Index] + 1))"],
      }),
      code({
        prompt: "Cash flow statement: add **Year** (Date.Year of TxnDate) and group by Year and Activity into **Net** (sum of Amount), sorted by Year then Activity.",
        starter: "let\n    Source = CashTransactions,\n    WithYear = ,\n    Grouped = ,\n    Sorted = \nin\n    Sorted",
        solution: 'let\n    Source = CashTransactions,\n    WithYear = Table.AddColumn(Source, "Year", each Date.Year([TxnDate]), Int64.Type),\n    Grouped = Table.Group(WithYear, {"Year", "Activity"}, {{"Net", each List.Sum([Amount]), type number}}),\n    Sorted = Table.Sort(Grouped, {{"Year", Order.Ascending}, {"Activity", Order.Ascending}})\nin\n    Sorted',
        hints: ['Group by {"Year", "Activity"}.'],
      }),
      arrange("Arrange the steps of a budget-vs-actual query.", ["Filter the year", "Add MonthStart", "Group by month and account", "Merge with Budget", "Add Variance"], ["Unpivot the budget"], "Filter and aggregate first; merge once both sides are at the same grain."),
      fill("Complete the test for an unpaid invoice.", "Table.SelectRows(Invoices, each [PaidDate] ___ ___)", ["=", "null"], "An empty cell is null in M, and you test for it with = null (or <> null for the opposite). Unlike SQL, M's = works with null, so each [PaidDate] = null keeps the unpaid invoices.", ["=", "<>", "null", "\"\"", "0"]),
    ]),
  ]),
];
