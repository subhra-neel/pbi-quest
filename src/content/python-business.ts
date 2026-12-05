import { code, concept, fill, lesson, match, mcq, unit } from "./types";

export const pythonBusinessUnits = [
  unit("Planning & finance analytics", "Stock, ABC analysis, forecast accuracy, budget variance, cash and receivables with pandas.", [
    lesson("Stock, cover and ABC", [
      concept(
        "More tables in your script",
        "Every planning table is loaded as a DataFrame by name: `Inventory`, `PurchaseOrders`, `Forecast`, `Expenses`, `Budget`, `Account`, `Invoices`, `CashTransactions`. Date columns are real datetimes, and blank dates arrive as `NaT`. In this lesson `dataset` is the table named in each exercise.",
        { analogy: "Same kitchen, bigger pantry: the ingredients you need for planning are already on the shelf, labelled." },
      ),
      code({
        prompt: "`dataset` is Inventory. Year-end stock value by category: keep the 2024-12-31 snapshot, add Product's Category, compute **StockValue** = ClosingUnits × UnitCost, and set `result` to Category and summed StockValue.",
        starter: 'inv = dataset[dataset["SnapshotDate"] == "2024-12-31"]\n\nresult = ',
        solution: 'inv = dataset[dataset["SnapshotDate"] == "2024-12-31"]\ninv = inv.merge(Product[["ProductKey", "Category"]], on="ProductKey")\ninv["StockValue"] = inv["ClosingUnits"] * inv["UnitCost"]\nresult = inv.groupby("Category", as_index=False)["StockValue"].sum()',
        check: { dataset: "Inventory" },
        hints: ['inv.merge(Product[["ProductKey", "Category"]], on="ProductKey")', 'groupby("Category", as_index=False)["StockValue"].sum()'],
      }),
      concept(
        "ABC analysis",
        "Rank products by revenue and add up their share as you go down the list. Products making up the first 80% of revenue are class **A** (watch them daily), the next 15% are **B**, the long tail is **C**. `cumsum()` gives the running total.",
        {
          analogy: "Your wardrobe: a few favourite items get worn most days (A), some now and then (B), and the rest sit at the back of the cupboard (C).",
          code: 'abc["CumShare"] = abc["Revenue"].cumsum() / abc["Revenue"].sum()\nabc["Class"] = np.where(abc["CumShare"] <= 0.8, "A", np.where(abc["CumShare"] <= 0.95, "B", "C"))',
        },
      ),
      code({
        prompt: "`dataset` is Sales. Revenue per product for 2024 is prepared, sorted high to low. Add **CumShare** (running share of total revenue) and **Class** (A ≤ 0.8, B ≤ 0.95, else C), and set `result` to the table.",
        starter: 'import numpy as np\ns = dataset[dataset["OrderDate"].dt.year == 2024].merge(Product[["ProductKey", "Product"]], on="ProductKey")\ns["Revenue"] = s["Quantity"] * s["UnitPrice"] * (1 - s["Discount"])\nabc = s.groupby("Product", as_index=False)["Revenue"].sum().sort_values("Revenue", ascending=False)\n\nresult = abc',
        solution: 'import numpy as np\ns = dataset[dataset["OrderDate"].dt.year == 2024].merge(Product[["ProductKey", "Product"]], on="ProductKey")\ns["Revenue"] = s["Quantity"] * s["UnitPrice"] * (1 - s["Discount"])\nabc = s.groupby("Product", as_index=False)["Revenue"].sum().sort_values("Revenue", ascending=False)\nabc["CumShare"] = abc["Revenue"].cumsum() / abc["Revenue"].sum()\nabc["Class"] = np.where(abc["CumShare"] <= 0.8, "A", np.where(abc["CumShare"] <= 0.95, "B", "C"))\nresult = abc',
        check: { dataset: "Sales", ordered: true, mustUse: ["cumsum"] },
        hints: ['abc["Revenue"].cumsum() / abc["Revenue"].sum()', "Nest np.where for three classes."],
        explain: "The three bikes alone bring in about 73% of 2024 revenue — class A, and also the products that keep running out of stock.",
      }),
      code({
        prompt: "`dataset` is Sales. Days of cover on 2024-12-31: ClosingUnits from Inventory, **Units90** = units sold after 2024-10-02 per product, **DaysOfCover** = ClosingUnits ÷ (Units90 ÷ 90). Keep products that sold (inner merge); `result` columns ProductKey, ClosingUnits, Units90, DaysOfCover.",
        starter: 'closing = Inventory[Inventory["SnapshotDate"] == "2024-12-31"][["ProductKey", "ClosingUnits"]]\nrecent = dataset[dataset["OrderDate"] > "2024-10-02"]\n\nresult = ',
        solution: 'closing = Inventory[Inventory["SnapshotDate"] == "2024-12-31"][["ProductKey", "ClosingUnits"]]\nrecent = dataset[dataset["OrderDate"] > "2024-10-02"]\nunits = recent.groupby("ProductKey", as_index=False)["Quantity"].sum().rename(columns={"Quantity": "Units90"})\ncover = closing.merge(units, on="ProductKey")\ncover["DaysOfCover"] = cover["ClosingUnits"] / (cover["Units90"] / 90)\nresult = cover',
        check: { dataset: "Sales" },
        hints: ['Group recent by ProductKey, sum Quantity, rename to Units90.', 'closing.merge(units, on="ProductKey") is an inner merge by default.'],
      }),
    ]),
    lesson("Forecast accuracy in pandas", [
      concept(
        "Same grain, then compare",
        "Forecast is per product per month. To compare, roll Sales up to the same grain: a **MonthStart** column (`dt.to_period(\"M\").dt.to_timestamp()`) and ProductKey. Then merge the forecast with the actuals; months with no sales get 0.",
        {
          analogy: "Grading an exam: you mark each answer against its own question — question by question, not by comparing the total length of the two papers.",
          code: 's["MonthStart"] = s["OrderDate"].dt.to_period("M").dt.to_timestamp()',
        },
      ),
      code({
        prompt: "`dataset` is Sales. Set `result` to 2024 actual units per month per product: columns MonthStart, ProductKey, Quantity.",
        starter: 's = dataset[dataset["OrderDate"].dt.year == 2024].copy()\n\nresult = ',
        solution: 's = dataset[dataset["OrderDate"].dt.year == 2024].copy()\ns["MonthStart"] = s["OrderDate"].dt.to_period("M").dt.to_timestamp()\nresult = s.groupby(["MonthStart", "ProductKey"], as_index=False)["Quantity"].sum()',
        check: { dataset: "Sales" },
        hints: ['s["MonthStart"] = s["OrderDate"].dt.to_period("M").dt.to_timestamp()', 'groupby(["MonthStart", "ProductKey"], as_index=False)["Quantity"].sum()'],
      }),
      code({
        prompt: "Now merge Forecast with those actuals (left, fill missing Quantity with 0), add Category, compute **AbsError** per row, and set `result` to Category, **Bias %** = (Σforecast − Σactual) ÷ Σactual and **WAPE** = ΣAbsError ÷ Σactual.",
        starter: 's = dataset[dataset["OrderDate"].dt.year == 2024].copy()\ns["MonthStart"] = s["OrderDate"].dt.to_period("M").dt.to_timestamp()\nactual = s.groupby(["MonthStart", "ProductKey"], as_index=False)["Quantity"].sum()\nfa = Forecast.merge(actual, on=["MonthStart", "ProductKey"], how="left").fillna({"Quantity": 0})\n\nresult = ',
        solution: 's = dataset[dataset["OrderDate"].dt.year == 2024].copy()\ns["MonthStart"] = s["OrderDate"].dt.to_period("M").dt.to_timestamp()\nactual = s.groupby(["MonthStart", "ProductKey"], as_index=False)["Quantity"].sum()\nfa = Forecast.merge(actual, on=["MonthStart", "ProductKey"], how="left").fillna({"Quantity": 0})\nfa = fa.merge(Product[["ProductKey", "Category"]], on="ProductKey")\nfa["AbsError"] = (fa["ForecastUnits"] - fa["Quantity"]).abs()\ng = fa.groupby("Category", as_index=False)[["ForecastUnits", "Quantity", "AbsError"]].sum()\ng["Bias %"] = (g["ForecastUnits"] - g["Quantity"]) / g["Quantity"]\ng["WAPE"] = g["AbsError"] / g["Quantity"]\nresult = g[["Category", "Bias %", "WAPE"]]',
        check: { dataset: "Sales" },
        hints: ['fa["AbsError"] = (fa["ForecastUnits"] - fa["Quantity"]).abs()', "Sum the three columns per Category, then divide."],
        explain: "Same answer as the DAX lesson: bikes and components over-forecast by about half, accessories under by about a fifth.",
      }),
      mcq(
        "Why not use MAPE — the average of each month's |error| ÷ actual?",
        ["Months with zero sales divide by zero and blow it up", "It's too slow", "pandas can't compute it", "It ignores bias"],
        0,
        "Kickstand sells 0 units every month. WAPE divides the summed errors by the summed actuals, so zero months are fine.",
      ),
    ]),
    lesson("Budget, cash and receivables", [
      code({
        prompt: "`dataset` is Expenses. 2024 budget vs actual by account: Account, **Amount** (actual), **BudgetAmount**, **Variance** and **Variance %**, largest variance first.",
        starter: 'a = dataset[dataset["ExpenseDate"].dt.year == 2024].groupby("Account", as_index=False)["Amount"].sum()\nb = Budget[Budget["MonthStart"].dt.year == 2024].groupby("Account", as_index=False)["BudgetAmount"].sum()\n\nresult = ',
        solution: 'a = dataset[dataset["ExpenseDate"].dt.year == 2024].groupby("Account", as_index=False)["Amount"].sum()\nb = Budget[Budget["MonthStart"].dt.year == 2024].groupby("Account", as_index=False)["BudgetAmount"].sum()\nv = b.merge(a, on="Account", how="left")\nv["Variance"] = v["Amount"] - v["BudgetAmount"]\nv["Variance %"] = v["Variance"] / v["BudgetAmount"]\nresult = v.sort_values("Variance", ascending=False)',
        check: { dataset: "Expenses", ordered: true },
        hints: ['b.merge(a, on="Account", how="left")', 'sort_values("Variance", ascending=False)'],
      }),
      concept(
        "Running balance with cumsum",
        "Group the ledger by month, then `cumsum()` the monthly net flows — each row becomes the balance at that month's end.",
        { analogy: "A savings jar: each month you add or take out some coins; what's inside is the running total.", code: 'm["Balance"] = m["Amount"].cumsum()' },
      ),
      code({
        prompt: "`dataset` is CashTransactions. Set `result` to **Month** (\"YYYY-MM\"), monthly net **Amount**, and running **Balance**.",
        starter: 'c = dataset.copy()\nc["Month"] = c["TxnDate"].dt.strftime("%Y-%m")\n\nresult = ',
        solution: 'c = dataset.copy()\nc["Month"] = c["TxnDate"].dt.strftime("%Y-%m")\nm = c.groupby("Month", as_index=False)["Amount"].sum()\nm["Balance"] = m["Amount"].cumsum()\nresult = m',
        check: { dataset: "CashTransactions", mustUse: ["cumsum"] },
        hints: ['m = c.groupby("Month", as_index=False)["Amount"].sum()', 'm["Balance"] = m["Amount"].cumsum()'],
      }),
      code({
        prompt: "`dataset` is Invoices. AR aging with pd.cut: for unpaid invoices compute **DaysOverdue** to 2024-12-31, bucket with bins [-10000, 0, 30, 60, 90, 10000] and labels Not due, 1-30, 31-60, 61-90, 90+, and set `result` to Bucket and summed Amount.",
        starter: 'import pandas as pd\nopen_inv = dataset[dataset["PaidDate"].isna()].copy()\n\nresult = ',
        solution: 'import pandas as pd\nopen_inv = dataset[dataset["PaidDate"].isna()].copy()\nopen_inv["DaysOverdue"] = (pd.Timestamp("2024-12-31") - open_inv["DueDate"]).dt.days\nopen_inv["Bucket"] = pd.cut(open_inv["DaysOverdue"], bins=[-10000, 0, 30, 60, 90, 10000], labels=["Not due", "1-30", "31-60", "61-90", "90+"])\nresult = open_inv.groupby("Bucket", as_index=False, observed=True)["Amount"].sum()',
        check: { dataset: "Invoices", mustUse: ["pd.cut"] },
        hints: ['(pd.Timestamp("2024-12-31") - open_inv["DueDate"]).dt.days', 'groupby("Bucket", as_index=False, observed=True) skips empty buckets.'],
      }),
      code({
        prompt: "`dataset` is CashTransactions. Plot the month-end cash balance as a line chart with a horizontal line at 0 (plt.axhline). Graded on running and using plt.plot.",
        starter: 'import matplotlib.pyplot as plt\nc = dataset.copy()\nc["Month"] = c["TxnDate"].dt.strftime("%Y-%m")\nm = c.groupby("Month")["Amount"].sum().cumsum()\n',
        solution: 'import matplotlib.pyplot as plt\nc = dataset.copy()\nc["Month"] = c["TxnDate"].dt.strftime("%Y-%m")\nm = c.groupby("Month")["Amount"].sum().cumsum()\nplt.plot(m.index, m.values, marker="o")\nplt.axhline(0, color="grey")\nplt.xticks(rotation=90)\nplt.title("Month-end cash balance")',
        check: { dataset: "CashTransactions", runOnly: true, mustUse: ["plt.plot"] },
        hints: ["plt.plot(m.index, m.values)", "plt.axhline(0) draws the zero line."],
      }),
      match("Match the pandas tool to the finance job.", [
        ["cumsum()", "Running cash balance"],
        ["pd.cut()", "Aging buckets"],
        ["merge(how=\"left\")", "Budget next to actual"],
        ["dt.to_period(\"M\")", "Roll dates up to months"],
      ]),
      fill("Unpaid invoices have a missing PaidDate.", 'dataset[dataset["PaidDate"].___()]', ["isna"], "A missing date is NaT (\"not a time\"), pandas' version of null for dates. You can't find it with == None; .isna() returns True for NaT/NaN, and .notna() gives the opposite.", ["isna", "notna", "isnull_", "empty"]),
    ]),
  ]),
];
