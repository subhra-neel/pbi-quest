import { code, concept, fill, lesson, match, mcq, unit } from "./types";

export const sqlBusinessUnits = [
  unit("Business metrics in SQL", "Stock, suppliers, budget variance, profit, receivables and cash — straight from the source tables.", [
    lesson("Inventory and suppliers", [
      concept(
        "The planning tables",
        "The database now also holds **Inventory** (month-end stock per product), **PurchaseOrders**, **Forecast**, **Expenses**, **Budget**, **Account**, **Invoices** and **CashTransactions**. Dates are stored as text like '2024-12-31', so `WHERE SnapshotDate = '2024-12-31'` picks the year-end snapshot.",
        {
          analogy: "A warehouse with several ledgers on the same shelf: sales slips, stock counts, delivery notes, bills and the bank book. SQL lets you open any two side by side.",
          code: "SELECT p.Product, i.ClosingUnits\nFROM Inventory i\nJOIN Product p ON p.ProductKey = i.ProductKey\nWHERE i.SnapshotDate = '2024-12-31';",
        },
      ),
      mcq(
        "Both Inventory and Product have a UnitCost column. You join them and write SELECT UnitCost … What happens?",
        ["An 'ambiguous column name' error — prefix it, e.g. i.UnitCost", "SQL picks the first table's column", "It returns both columns", "It averages them"],
        0,
        "Whenever joined tables share a column name, say which table you mean with its alias.",
      ),
      code({
        prompt: "Year-end stock value by category: **Category** and **StockValue** = SUM(ClosingUnits × Inventory's UnitCost) for the 2024-12-31 snapshot.",
        starter: "SELECT p.Category, \nFROM Inventory i\nJOIN Product p ON p.ProductKey = i.ProductKey\nWHERE ",
        solution: "SELECT p.Category, SUM(i.ClosingUnits * i.UnitCost) AS StockValue\nFROM Inventory i\nJOIN Product p ON p.ProductKey = i.ProductKey\nWHERE i.SnapshotDate = '2024-12-31'\nGROUP BY p.Category;",
        hints: ["SUM(i.ClosingUnits * i.UnitCost) AS StockValue", "GROUP BY p.Category"],
      }),
      code({
        prompt: "Reorder alert: Product, ClosingUnits and ReorderPoint for products at or below their reorder point on 2024-12-31.",
        starter: "SELECT p.Product, i.ClosingUnits, i.ReorderPoint\nFROM Inventory i\nJOIN Product p ON p.ProductKey = i.ProductKey\nWHERE ",
        solution: "SELECT p.Product, i.ClosingUnits, i.ReorderPoint\nFROM Inventory i\nJOIN Product p ON p.ProductKey = i.ProductKey\nWHERE i.SnapshotDate = '2024-12-31' AND i.ClosingUnits <= i.ReorderPoint;",
        hints: ["Two conditions joined with AND."],
      }),
      concept(
        "Supplier scorecard",
        "Expedited is stored as 1/0. For on-time performance, look only at received, non-rush orders. `SUM(CASE WHEN … THEN 1 ELSE 0 END)` counts the rows that meet a condition.",
        {
          analogy: "A report card per supplier: how many deliveries, how long they took, how many were late.",
          code: "SELECT Supplier, COUNT(*) AS Orders,\n  SUM(CASE WHEN ReceivedDate > ExpectedDate THEN 1 ELSE 0 END) AS LateOrders\nFROM PurchaseOrders\nWHERE Expedited = 0 AND ReceivedDate IS NOT NULL\nGROUP BY Supplier;",
        },
      ),
      code({
        prompt: "Supplier scorecard for received, non-expedited orders: Supplier, **Orders**, **AvgLeadDays** (average DATEDIFF(day, OrderDate, ReceivedDate)) and **LateOrders**, most late orders first.",
        starter: "SELECT Supplier,\n  COUNT(*) AS Orders,\n  \nFROM PurchaseOrders\nWHERE Expedited = 0 AND ReceivedDate IS NOT NULL\nGROUP BY Supplier\nORDER BY ",
        solution: "SELECT Supplier,\n  COUNT(*) AS Orders,\n  AVG(DATEDIFF(day, OrderDate, ReceivedDate)) AS AvgLeadDays,\n  SUM(CASE WHEN ReceivedDate > ExpectedDate THEN 1 ELSE 0 END) AS LateOrders\nFROM PurchaseOrders\nWHERE Expedited = 0 AND ReceivedDate IS NOT NULL\nGROUP BY Supplier\nORDER BY LateOrders DESC;",
        check: { mustUse: ["CASE"] },
        hints: ["AVG(DATEDIFF(day, OrderDate, ReceivedDate)) AS AvgLeadDays", "SUM(CASE WHEN ReceivedDate > ExpectedDate THEN 1 ELSE 0 END) AS LateOrders"],
      }),
      code({
        prompt: "Rush-order cost per year: **Yr** and **RushPremium** = SUM(Units × (PurchaseOrders.UnitCost − Product.UnitCost)) for expedited orders.",
        starter: "SELECT YEAR(po.OrderDate) AS Yr,\n  \nFROM PurchaseOrders po\nJOIN Product p ON p.ProductKey = po.ProductKey\n",
        solution: "SELECT YEAR(po.OrderDate) AS Yr,\n  SUM(po.Units * (po.UnitCost - p.UnitCost)) AS RushPremium\nFROM PurchaseOrders po\nJOIN Product p ON p.ProductKey = po.ProductKey\nWHERE po.Expedited = 1\nGROUP BY YEAR(po.OrderDate);",
        hints: ["WHERE po.Expedited = 1", "GROUP BY YEAR(po.OrderDate)"],
      }),
    ]),
    lesson("Budget, profit and data quality", [
      concept(
        "Aggregate first, then join",
        "Expenses has many rows per account; Budget has one per account per month. Joining the raw tables would multiply rows. Summarise each side to the same grain in its own CTE, then join the summaries.",
        {
          analogy: "Comparing two shopping lists: total each one by aisle first, then compare aisle by aisle — not every item against every item.",
          code: "WITH a AS (SELECT Account, SUM(Amount) AS Actual FROM Expenses GROUP BY Account),\n     b AS (SELECT Account, SUM(BudgetAmount) AS Budget FROM Budget GROUP BY Account)\nSELECT b.Account, a.Actual, b.Budget\nFROM b LEFT JOIN a ON a.Account = b.Account;",
        },
      ),
      code({
        prompt: "2024 budget vs actual by account: Account, **Actual**, **Budget**, **Variance** (actual − budget), largest variance first.",
        starter: "WITH a AS (\n  SELECT Account, SUM(Amount) AS Actual\n  FROM Expenses\n  WHERE YEAR(ExpenseDate) = 2024\n  GROUP BY Account\n), b AS (\n  \n)\nSELECT ",
        solution: "WITH a AS (\n  SELECT Account, SUM(Amount) AS Actual\n  FROM Expenses\n  WHERE YEAR(ExpenseDate) = 2024\n  GROUP BY Account\n), b AS (\n  SELECT Account, SUM(BudgetAmount) AS Budget\n  FROM Budget\n  WHERE YEAR(MonthStart) = 2024\n  GROUP BY Account\n)\nSELECT b.Account, a.Actual, b.Budget, a.Actual - b.Budget AS Variance\nFROM b\nLEFT JOIN a ON a.Account = b.Account\nORDER BY Variance DESC;",
        check: { mustUse: ["WITH"] },
        hints: ["The second CTE mirrors the first, on Budget with YEAR(MonthStart) = 2024.", "ORDER BY Variance DESC"],
      }),
      code({
        prompt: "Yearly profit ladder: **Yr**, **Revenue** (net of discount), **GrossProfit** (revenue − COGS at Product.UnitCost), **Opex** and **OperatingProfit**, by year.",
        starter: "WITH rev AS (\n  SELECT YEAR(s.OrderDate) AS Yr,\n    SUM(s.Quantity * s.UnitPrice * (1 - s.Discount)) AS Revenue,\n    SUM(s.Quantity * p.UnitCost) AS COGS\n  FROM Sales s\n  JOIN Product p ON p.ProductKey = s.ProductKey\n  GROUP BY YEAR(s.OrderDate)\n), opex AS (\n  \n)\nSELECT ",
        solution: "WITH rev AS (\n  SELECT YEAR(s.OrderDate) AS Yr,\n    SUM(s.Quantity * s.UnitPrice * (1 - s.Discount)) AS Revenue,\n    SUM(s.Quantity * p.UnitCost) AS COGS\n  FROM Sales s\n  JOIN Product p ON p.ProductKey = s.ProductKey\n  GROUP BY YEAR(s.OrderDate)\n), opex AS (\n  SELECT YEAR(ExpenseDate) AS Yr, SUM(Amount) AS Opex\n  FROM Expenses\n  GROUP BY YEAR(ExpenseDate)\n)\nSELECT r.Yr, r.Revenue, r.Revenue - r.COGS AS GrossProfit, o.Opex,\n  r.Revenue - r.COGS - o.Opex AS OperatingProfit\nFROM rev r\nJOIN opex o ON o.Yr = r.Yr\nORDER BY r.Yr;",
        hints: ["opex: SELECT YEAR(ExpenseDate) AS Yr, SUM(Amount) AS Opex FROM Expenses GROUP BY YEAR(ExpenseDate)", "Join the two CTEs on Yr."],
        explain: "A 10k operating loss in 2023 turns into a 9.7k profit in 2024.",
      }),
      code({
        prompt: "Find duplicate expense entries: ExpenseDate, Vendor, Amount and **Entries** for combinations that appear more than once.",
        starter: "SELECT ExpenseDate, Vendor, Amount, COUNT(*) AS Entries\nFROM Expenses\n",
        solution: "SELECT ExpenseDate, Vendor, Amount, COUNT(*) AS Entries\nFROM Expenses\nGROUP BY ExpenseDate, Vendor, Amount\nHAVING COUNT(*) > 1;",
        check: { mustUse: ["HAVING"] },
        hints: ["GROUP BY all three columns, then HAVING COUNT(*) > 1."],
      }),
      match("Match the metric to its SQL ingredient.", [
        ["Budget variance", "Two CTEs joined on Account"],
        ["Duplicate check", "GROUP BY … HAVING COUNT(*) > 1"],
        ["Late deliveries", "SUM(CASE WHEN … THEN 1 ELSE 0 END)"],
        ["Running balance", "SUM(…) OVER (ORDER BY …)"],
      ]),
    ]),
    lesson("Receivables and cash", [
      concept(
        "Aging buckets",
        "Unpaid invoices have PaidDate IS NULL. Days overdue = DATEDIFF(day, DueDate, '2024-12-31'). Compute it once in a CTE, then bucket it with CASE and sum by bucket.",
        {
          analogy: "Sorting unpaid IOUs into piles on your desk: not due yet, a month late, two months late, and the 'probably never' pile.",
          code: "WITH open_inv AS (\n  SELECT Amount, DATEDIFF(day, DueDate, '2024-12-31') AS DaysOverdue\n  FROM Invoices\n  WHERE PaidDate IS NULL\n)\nSELECT * FROM open_inv;",
        },
      ),
      code({
        prompt: "AR aging: **Bucket** ('Not due' ≤ 0, '1-30', '31-60', '61-90', else '90+'), **OpenAR** (sum of Amount) and **Invoices** (count) for unpaid invoices as of 2024-12-31.",
        starter: "WITH open_inv AS (\n  SELECT Amount, DATEDIFF(day, DueDate, '2024-12-31') AS DaysOverdue\n  FROM Invoices\n  WHERE PaidDate IS NULL\n)\nSELECT ",
        solution: "WITH open_inv AS (\n  SELECT Amount, DATEDIFF(day, DueDate, '2024-12-31') AS DaysOverdue\n  FROM Invoices\n  WHERE PaidDate IS NULL\n)\nSELECT\n  CASE WHEN DaysOverdue <= 0 THEN 'Not due'\n       WHEN DaysOverdue <= 30 THEN '1-30'\n       WHEN DaysOverdue <= 60 THEN '31-60'\n       WHEN DaysOverdue <= 90 THEN '61-90'\n       ELSE '90+' END AS Bucket,\n  SUM(Amount) AS OpenAR,\n  COUNT(*) AS Invoices\nFROM open_inv\nGROUP BY Bucket;",
        hints: ["CASE WHEN DaysOverdue <= 0 THEN 'Not due' WHEN DaysOverdue <= 30 THEN '1-30' … ELSE '90+' END AS Bucket", "GROUP BY Bucket"],
      }),
      code({
        prompt: "Average days to pay per customer for paid Net 30 invoices: Customer and **AvgDaysToPay**, slowest first.",
        starter: "SELECT c.Customer,\n  \nFROM Invoices i\nJOIN Customer c ON c.CustomerKey = i.CustomerKey\nWHERE ",
        solution: "SELECT c.Customer,\n  AVG(DATEDIFF(day, i.InvoiceDate, i.PaidDate)) AS AvgDaysToPay\nFROM Invoices i\nJOIN Customer c ON c.CustomerKey = i.CustomerKey\nWHERE i.Terms = 'Net 30' AND i.PaidDate IS NOT NULL\nGROUP BY c.Customer\nORDER BY AvgDaysToPay DESC;",
        hints: ["WHERE i.Terms = 'Net 30' AND i.PaidDate IS NOT NULL", "ORDER BY AvgDaysToPay DESC"],
      }),
      code({
        prompt: "Month-end cash balance: **Month** (LEFT(TxnDate, 7)), **Net** (sum of Amount) and a running **Balance** with SUM() OVER, by month.",
        starter: "WITH m AS (\n  SELECT LEFT(TxnDate, 7) AS Month, SUM(Amount) AS Net\n  FROM CashTransactions\n  GROUP BY LEFT(TxnDate, 7)\n)\nSELECT ",
        solution: "WITH m AS (\n  SELECT LEFT(TxnDate, 7) AS Month, SUM(Amount) AS Net\n  FROM CashTransactions\n  GROUP BY LEFT(TxnDate, 7)\n)\nSELECT Month, Net, SUM(Net) OVER (ORDER BY Month) AS Balance\nFROM m\nORDER BY Month;",
        check: { mustUse: ["OVER"] },
        hints: ["SUM(Net) OVER (ORDER BY Month) AS Balance"],
        explain: "The balance bottoms out in May 2024, right after the 6,000 shop fit-out.",
      }),
      code({
        prompt: "Cash flow statement: **Yr**, Activity and **Net** (sum of Amount), sorted by year then activity.",
        starter: "",
        solution: "SELECT YEAR(TxnDate) AS Yr, Activity, SUM(Amount) AS Net\nFROM CashTransactions\nGROUP BY YEAR(TxnDate), Activity\nORDER BY Yr, Activity;",
        hints: ["GROUP BY YEAR(TxnDate), Activity"],
      }),
      fill("Complete the filter for money still owed to us.", "SELECT SUM(Amount) FROM Invoices WHERE PaidDate ___ ___;", ["IS", "NULL"], "Missing values are NULL, and you test them with IS NULL — never = NULL.", ["IS", "=", "NULL", "''", "0"]),
    ]),
  ]),
];
