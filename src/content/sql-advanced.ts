import { code, concept, lesson, mcq, unit } from "./types";

/*
 * Advanced SQL for analysts: window frames, NTILE, date spines with a
 * recursive CTE, purchase gaps with LAG, conditional pivots, latest-per-group,
 * and how SQL meets Power BI (views, native queries, folding).
 */

const MONTHLY = `WITH M AS (
  SELECT LEFT(OrderDate, 7) AS Month, SUM(Quantity * UnitPrice) AS Revenue
  FROM Sales
  WHERE YEAR(OrderDate) = 2024
  GROUP BY LEFT(OrderDate, 7)
)`;

const SPINE = `WITH Months AS (
  SELECT '2024-01-01' AS MonthStart
  UNION ALL
  SELECT DATEADD(month, 1, MonthStart) FROM Months WHERE MonthStart < '2024-12-01'
)`;

export const sqlAdvancedUnits = [
  unit("Advanced SQL for analysts", "Window frames, quartiles, date spines, purchase gaps, pivots and latest-per-group.", [
    lesson("Window frames", [
      concept(
        "Choose which rows the window sees",
        "A window function can look at a **frame** of rows around the current one:\n\n- `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: everything so far (running total).\n- `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`: this row and the two before (3-period moving average).\n\nSpell the frame out: without it, a window with ORDER BY uses RANGE, which treats tied values as one block.",
        {
          analogy: "A spotlight on a stage. ORDER BY lines the actors up; the frame says how wide the spotlight is around the one speaking.",
          code: `${MONTHLY}\nSELECT Month, Revenue,\n  AVG(Revenue) OVER (ORDER BY Month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS Avg3M\nFROM M\nORDER BY Month;`,
        },
      ),
      code({
        prompt: "Using the monthly 2024 revenue CTE, return Month, Revenue and **RunningRevenue** (running total with an explicit ROWS frame), ordered by Month.",
        starter: `${MONTHLY}\nSELECT Month, Revenue\nFROM M\nORDER BY Month;`,
        solution: `${MONTHLY}\nSELECT Month, Revenue,\n  SUM(Revenue) OVER (ORDER BY Month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS RunningRevenue\nFROM M\nORDER BY Month;`,
        check: { mustUse: ["ROWS BETWEEN", "UNBOUNDED PRECEDING"] },
        hints: ["SUM(Revenue) OVER (ORDER BY Month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)"],
      }),
      code({
        prompt: "Now **Avg3M**: the average of this month's and the previous two months' revenue. Return Month, Revenue and Avg3M, ordered by Month.",
        starter: `${MONTHLY}\nSELECT Month, Revenue\nFROM M\nORDER BY Month;`,
        solution: `${MONTHLY}\nSELECT Month, Revenue,\n  AVG(Revenue) OVER (ORDER BY Month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS Avg3M\nFROM M\nORDER BY Month;`,
        check: { mustUse: ["2 PRECEDING"] },
        hints: ["AVG(Revenue) OVER (ORDER BY Month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)"],
      }),
      code({
        prompt: "Split customers into revenue quartiles: Customer, **Revenue** (all-time SUM of Quantity × UnitPrice) and **Quartile** = NTILE(4) over revenue, highest first. Order by Revenue descending.",
        starter: "SELECT c.Customer, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Customer c ON c.CustomerKey = s.CustomerKey\nGROUP BY c.Customer\nORDER BY Revenue DESC;",
        solution: "SELECT c.Customer, SUM(s.Quantity * s.UnitPrice) AS Revenue,\n  NTILE(4) OVER (ORDER BY SUM(s.Quantity * s.UnitPrice) DESC) AS Quartile\nFROM Sales s\nJOIN Customer c ON c.CustomerKey = s.CustomerKey\nGROUP BY c.Customer\nORDER BY Revenue DESC;",
        check: { mustUse: ["NTILE"] },
        hints: ["NTILE(4) OVER (ORDER BY SUM(s.Quantity * s.UnitPrice) DESC)", "Window functions run after GROUP BY, so they can use the aggregate."],
      }),
      mcq(
        "Two months have exactly the same revenue. With `SUM(Revenue) OVER (ORDER BY Revenue)` and no frame, what happens to the running total on those two rows?",
        ["Each row adds only itself", "Both rows show the same total including both, because the default RANGE frame treats ties as one block", "SQL raises an error", "The second row is skipped"],
        1,
        "That's why explicit ROWS frames are safer for running totals.",
      ),
    ]),
    lesson("Date spines and gaps", [
      concept(
        "Missing months disappear",
        "GROUP BY only returns months that have rows. If Components sold nothing in February, February simply isn't in the result, and charts or moving averages silently skip it.\n\nThe fix is a **date spine**: generate every month with a recursive CTE, then LEFT JOIN the data onto it and turn missing values into 0.",
        {
          analogy: "A school register lists every pupil, present or not. Join the attendance onto the register and absences show up as gaps instead of disappearing.",
          code: `${SPINE}\nSELECT MonthStart FROM Months;`,
        },
      ),
      code({
        prompt: "Monthly 2024 revenue for the **Components** category, including months with no sales as 0. Use the Months spine, LEFT JOIN the sales, and return MonthStart and **Revenue** ordered by MonthStart.",
        starter: `SELECT LEFT(s.OrderDate, 7) AS Month, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE p.Category = 'Components' AND YEAR(s.OrderDate) = 2024\nGROUP BY LEFT(s.OrderDate, 7)\nORDER BY Month;`,
        solution: `${SPINE},\nC AS (\n  SELECT LEFT(s.OrderDate, 7) AS Month, SUM(s.Quantity * s.UnitPrice) AS Revenue\n  FROM Sales s\n  JOIN Product p ON p.ProductKey = s.ProductKey\n  WHERE p.Category = 'Components' AND YEAR(s.OrderDate) = 2024\n  GROUP BY LEFT(s.OrderDate, 7)\n)\nSELECT m.MonthStart, COALESCE(c.Revenue, 0) AS Revenue\nFROM Months m\nLEFT JOIN C c ON c.Month = LEFT(m.MonthStart, 7)\nORDER BY m.MonthStart;`,
        check: { mustUse: ["UNION ALL", "LEFT JOIN"] },
        hints: ["Start from the Months spine and LEFT JOIN a CTE of monthly Components revenue.", "Join on LEFT(m.MonthStart, 7) = the month text.", "COALESCE(c.Revenue, 0) turns the missing month into 0."],
        explain: "February 2024 had no Components sales; it now shows 0 instead of vanishing.",
      }),
      concept(
        "Time between purchases",
        "`LAG(OrderDate) OVER (PARTITION BY CustomerKey ORDER BY OrderDate)` gives each order the customer's **previous** order date. DATEDIFF between the two is the gap. Average it per customer to see who buys often and who is drifting away.",
        { code: "LAG(OrderDate) OVER (PARTITION BY CustomerKey ORDER BY OrderDate) AS PrevDate" },
      ),
      code({
        prompt: "For each customer, **AvgGapDays** = the average number of days between consecutive orders (use distinct order dates, LAG and DATEDIFF), rounded to 1 decimal. Return Customer and AvgGapDays, ordered by AvgGapDays.",
        starter: "SELECT c.Customer, COUNT(DISTINCT s.OrderDate) AS OrderDays\nFROM Sales s\nJOIN Customer c ON c.CustomerKey = s.CustomerKey\nGROUP BY c.Customer;",
        solution:
          "WITH D AS (\n  SELECT DISTINCT CustomerKey, OrderDate FROM Sales\n),\nG AS (\n  SELECT CustomerKey,\n    DATEDIFF(day, LAG(OrderDate) OVER (PARTITION BY CustomerKey ORDER BY OrderDate), OrderDate) AS GapDays\n  FROM D\n)\nSELECT c.Customer, ROUND(AVG(g.GapDays), 1) AS AvgGapDays\nFROM G g\nJOIN Customer c ON c.CustomerKey = g.CustomerKey\nWHERE g.GapDays IS NOT NULL\nGROUP BY c.Customer\nORDER BY AvgGapDays;",
        check: { mustUse: ["LAG", "PARTITION BY"] },
        hints: ["First a CTE of distinct (CustomerKey, OrderDate).", "DATEDIFF(day, LAG(OrderDate) OVER (PARTITION BY CustomerKey ORDER BY OrderDate), OrderDate)", "The first order has no previous date, so filter out NULL gaps before averaging."],
      }),
    ]),
    lesson("Pivots and latest-per-group", [
      concept(
        "Pivot with conditional aggregation",
        "Different databases spell PIVOT differently, but `SUM(CASE WHEN … THEN value ELSE 0 END)` works everywhere: one column per condition.",
        { code: "SELECT p.Category,\n  SUM(CASE WHEN YEAR(s.OrderDate) = 2023 THEN s.Quantity * s.UnitPrice ELSE 0 END) AS Rev2023\nFROM Sales s JOIN Product p ON p.ProductKey = s.ProductKey\nGROUP BY p.Category;" },
      ),
      code({
        prompt: "One row per Category with **Rev2023**, **Rev2024** and **Growth** (Rev2024 − Rev2023), ordered by Growth descending.",
        starter: "SELECT p.Category, YEAR(s.OrderDate) AS Yr, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nGROUP BY p.Category, YEAR(s.OrderDate);",
        solution:
          "SELECT p.Category,\n  SUM(CASE WHEN YEAR(s.OrderDate) = 2023 THEN s.Quantity * s.UnitPrice ELSE 0 END) AS Rev2023,\n  SUM(CASE WHEN YEAR(s.OrderDate) = 2024 THEN s.Quantity * s.UnitPrice ELSE 0 END) AS Rev2024,\n  SUM(CASE WHEN YEAR(s.OrderDate) = 2024 THEN s.Quantity * s.UnitPrice ELSE 0 END)\n    - SUM(CASE WHEN YEAR(s.OrderDate) = 2023 THEN s.Quantity * s.UnitPrice ELSE 0 END) AS Growth\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nGROUP BY p.Category\nORDER BY Growth DESC;",
        check: { mustUse: ["CASE WHEN"] },
        hints: ["SUM(CASE WHEN YEAR(s.OrderDate) = 2024 THEN s.Quantity * s.UnitPrice ELSE 0 END) AS Rev2024", "Growth repeats the two expressions with a minus between them."],
      }),
      code({
        prompt: "The **latest invoice** per customer: Customer, InvoiceDate and Amount of each customer's most recent invoice (ROW_NUMBER partitioned by customer, newest first). Order by Customer.",
        starter: "SELECT c.Customer, MAX(i.InvoiceDate) AS InvoiceDate\nFROM Invoices i\nJOIN Customer c ON c.CustomerKey = i.CustomerKey\nGROUP BY c.Customer\nORDER BY c.Customer;",
        solution:
          "WITH R AS (\n  SELECT CustomerKey, InvoiceDate, Amount,\n    ROW_NUMBER() OVER (PARTITION BY CustomerKey ORDER BY InvoiceDate DESC, InvoiceID DESC) AS rn\n  FROM Invoices\n)\nSELECT c.Customer, r.InvoiceDate, r.Amount\nFROM R r\nJOIN Customer c ON c.CustomerKey = r.CustomerKey\nWHERE r.rn = 1\nORDER BY c.Customer;",
        check: { mustUse: ["ROW_NUMBER", "PARTITION BY"] },
        hints: ["ROW_NUMBER() OVER (PARTITION BY CustomerKey ORDER BY InvoiceDate DESC, InvoiceID DESC) AS rn", "Keep rn = 1. The InvoiceID tiebreak picks one row if two invoices share a date."],
        explain: "MAX(InvoiceDate) gives the date, but not the Amount that goes with it. ROW_NUMBER keeps the whole row.",
      }),
      concept(
        "Where SQL meets Power BI",
        "- Prefer a **view** in the database over SQL pasted into Power BI: it's reusable, reviewable and folds.\n- A **native query** (SQL typed in the connector) usually stops later Power Query steps from folding, so do all the shaping in the SQL or none.\n- In **DirectQuery**, every visual sends SQL to the source, so the database's speed is the report's speed.\n- Push heavy joins and aggregations to SQL; keep business logic that users slice and filter in DAX measures.",
        { analogy: "Ask the warehouse to pack the order (SQL) rather than shipping you every shelf to sort at home (Power Query on raw tables)." },
      ),
      mcq(
        "You paste a SQL query into Power BI's SQL Server connector and then add Power Query filter steps. What usually happens?",
        ["The filters fold into your SQL", "Later steps typically don't fold and run in Power Query after the full result arrives", "The query fails", "Power BI rewrites your SQL as a view"],
        1,
        "Native queries are treated as opaque. Put the filter in the SQL (or a view) so the database does it.",
      ),
    ]),
  ]),
];
