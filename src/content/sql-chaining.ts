import { code, concept, fill, lesson, match, mcq, unit } from "./types";

/*
 * Complex filtering and chained queries: operator precedence, IN/BETWEEN/LIKE,
 * NULL traps, EXISTS / NOT EXISTS / correlated subqueries, the LEFT JOIN
 * ON-vs-WHERE trap, multi-step CTE pipelines, and multi-statement runs with
 * temporary tables and views.
 */

const LINES = `Lines AS (
  SELECT s.OrderID, s.OrderDate, YEAR(s.OrderDate) AS Yr, s.CustomerKey, s.Channel,
         p.Product, p.Category,
         s.Quantity * s.UnitPrice * (1 - s.Discount) AS Revenue
  FROM Sales s
  JOIN Product p ON p.ProductKey = s.ProductKey
)`;

const CATYEAR = `CatYear AS (
  SELECT Category,
         SUM(CASE WHEN Yr = 2023 THEN Revenue ELSE 0 END) AS Rev2023,
         SUM(CASE WHEN Yr = 2024 THEN Revenue ELSE 0 END) AS Rev2024
  FROM Lines
  GROUP BY Category
)`;

const GROWING = `Growing AS (
  SELECT Category, Rev2024 - Rev2023 AS Growth
  FROM CatYear
  WHERE Rev2024 > Rev2023 * 4
)`;

const STAGE = `-- Stage 1: one clean row per order line
CREATE TEMP TABLE OrderLines AS
SELECT s.OrderID, YEAR(s.OrderDate) AS Yr, c.Customer, c.Country,
       s.Quantity * s.UnitPrice * (1 - s.Discount) AS Revenue
FROM Sales s
JOIN Customer c ON c.CustomerKey = s.CustomerKey;`;

const VIEW_STAGE = `-- Stage 1: one clean row per order line, saved as a view
CREATE VIEW OrderLines AS
SELECT s.OrderID, YEAR(s.OrderDate) AS Yr, c.Customer, c.Country,
       s.Quantity * s.UnitPrice * (1 - s.Discount) AS Revenue
FROM Sales s
JOIN Customer c ON c.CustomerKey = s.CustomerKey;`;

export const sqlChainingUnits = [
  unit("Complex filtering and query chains", "Precedence, IN/BETWEEN/LIKE, NULL traps, EXISTS and NOT EXISTS, multi-step CTE pipelines, and runs with temporary tables and views.", [
    lesson("Combining conditions", [
      concept(
        "AND before OR, so use brackets",
        "SQL evaluates `AND` before `OR`, the way multiplication comes before addition. So\n\n`WHERE Channel = 'Online' AND Category = 'Bikes' OR Category = 'Accessories'`\n\nmeans *(Online bikes) or (any accessories)*, which is probably not what you meant. Bracket every mix of AND and OR, and shorten lists with the helpers:\n\n- `Category IN ('Bikes', 'Accessories')` instead of several ORs\n- `OrderDate BETWEEN '2024-04-01' AND '2024-06-30'` (both ends included)\n- `Product LIKE '%Bike'` (`%` = any text, `_` = one character)\n- `NOT IN`, `NOT LIKE`, `NOT BETWEEN` for the opposite.",
        {
          analogy: "A nightclub door rule: \"VIPs, or guests over 18 on the list\". Without brackets the bouncer might read it as \"VIPs or over-18s, who must be on the list\": very different queues.",
          code: "SELECT COUNT(*)\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE s.Channel = 'Online'\n  AND p.Category IN ('Bikes', 'Accessories')\n  AND YEAR(s.OrderDate) = 2024;",
        },
      ),
      code({
        prompt: "This query is meant to show **2024 online** sales of **Bikes or Accessories**, but the precedence is wrong, so it includes store sales and 2023. Fix the WHERE clause (brackets or IN). Return Category, **Lines** (count) and **Revenue** (Quantity × UnitPrice), ordered by Category.",
        starter:
          "SELECT p.Category, COUNT(*) AS Lines, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE s.Channel = 'Online' AND p.Category = 'Bikes' OR p.Category = 'Accessories' AND YEAR(s.OrderDate) = 2024\nGROUP BY p.Category\nORDER BY p.Category;",
        solution:
          "SELECT p.Category, COUNT(*) AS Lines, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE s.Channel = 'Online'\n  AND p.Category IN ('Bikes', 'Accessories')\n  AND YEAR(s.OrderDate) = 2024\nGROUP BY p.Category\nORDER BY p.Category;",
        check: {},
        hints: ["The starter reads as (Online AND Bikes) OR (Accessories AND 2024).", "Replace the two category tests with p.Category IN ('Bikes', 'Accessories') so every AND applies to it."],
      }),
      code({
        prompt: "Units sold per product in **Q2 2024** (1 April to 30 June) for products whose name **ends in \"Bike\"**. Use BETWEEN for the dates and LIKE for the name. Return Product and **Units**, largest first.",
        starter: "SELECT p.Product, SUM(s.Quantity) AS Units\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nGROUP BY p.Product;",
        solution:
          "SELECT p.Product, SUM(s.Quantity) AS Units\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE s.OrderDate BETWEEN '2024-04-01' AND '2024-06-30'\n  AND p.Product LIKE '%Bike'\nGROUP BY p.Product\nORDER BY Units DESC;",
        check: { mustUse: ["BETWEEN", "LIKE"] },
        hints: ["Dates are stored as text 'YYYY-MM-DD', so BETWEEN '2024-04-01' AND '2024-06-30' works.", "p.Product LIKE '%Bike'", "ORDER BY Units DESC"],
      }),
      code({
        prompt: "**Full-price store sales outside Bikes**: Channel is Store, no discount (Discount = 0) and the category is **not** Bikes (use NOT IN). Return Category and **Revenue**, largest first.",
        starter: "SELECT p.Category, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE s.Channel = 'Store'\nGROUP BY p.Category\nORDER BY Revenue DESC;",
        solution:
          "SELECT p.Category, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Product p ON p.ProductKey = s.ProductKey\nWHERE s.Channel = 'Store'\n  AND s.Discount = 0\n  AND p.Category NOT IN ('Bikes')\nGROUP BY p.Category\nORDER BY Revenue DESC;",
        check: { mustUse: ["NOT IN"] },
        hints: ["Add AND s.Discount = 0", "AND p.Category NOT IN ('Bikes'). NOT IN takes a list, so it scales when more categories need excluding."],
      }),
      mcq(
        "How does SQL read `WHERE a OR b AND c`?",
        ["(a OR b) AND c", "a OR (b AND c)", "It's an error", "Left to right, so (a OR b) AND c"],
        1,
        "AND binds tighter than OR. Bracket mixed conditions so the meaning is obvious to the database and to the next person reading it.",
      ),
      fill("Keep only these two categories.", "WHERE p.Category ___ ('Bikes', 'Clothing')", ["IN"], "IN tests membership in a list, so it's a shorter, safer way to write p.Category = 'Bikes' OR p.Category = 'Clothing' (no AND/OR bracket traps). NOT IN excludes the list, but beware NULLs in a NOT IN subquery.", ["IN", "LIKE", "BETWEEN", "="]),
    ]),
    lesson("NULLs in filters", [
      concept(
        "NULL means \"unknown\"",
        "NULL isn't a value, it's \"don't know\". Any comparison with it is unknown too, so a row with `PaidDate = NULL` is **never** returned. Use:\n\n- `IS NULL` / `IS NOT NULL` to test for it,\n- `COALESCE(col, fallback)` to swap in a value,\n- care with `NOT IN (subquery)`: if the subquery returns a NULL, NOT IN returns **no rows at all**. `NOT EXISTS` doesn't have that trap.",
        {
          analogy: "Asking \"is this sealed envelope's amount equal to that one's?\" The only honest answer is \"don't know\", and SQL drops rows whose WHERE answer isn't a clear yes.",
          code: "SELECT InvoiceID, Amount\nFROM Invoices\nWHERE PaidDate IS NULL;",
        },
      ),
      code({
        prompt: "List **unpaid invoices already overdue at 31 Dec 2024** (PaidDate is NULL and DueDate before '2024-12-31'). Return Customer, InvoiceID, Amount and **DaysOverdue** = DATEDIFF(day, DueDate, '2024-12-31'), most overdue first.",
        starter: "SELECT c.Customer, i.InvoiceID, i.Amount\nFROM Invoices i\nJOIN Customer c ON c.CustomerKey = i.CustomerKey\nWHERE i.PaidDate = NULL;",
        solution:
          "SELECT c.Customer, i.InvoiceID, i.Amount,\n       DATEDIFF(day, i.DueDate, '2024-12-31') AS DaysOverdue\nFROM Invoices i\nJOIN Customer c ON c.CustomerKey = i.CustomerKey\nWHERE i.PaidDate IS NULL\n  AND i.DueDate < '2024-12-31'\nORDER BY DaysOverdue DESC;",
        check: { mustUse: ["IS NULL"] },
        hints: ["= NULL is never true. Use i.PaidDate IS NULL.", "AND i.DueDate < '2024-12-31'", "DATEDIFF(day, i.DueDate, '2024-12-31') AS DaysOverdue"],
        explain: "All seven are Lena Fischer's. The receivables story from the dataset, in one query.",
      }),
      code({
        prompt: "Purchase orders **not yet received**: return PONumber, Supplier, OrderDate and **Status** = 'Open', using COALESCE to turn a missing ReceivedDate into that word. Keep only those rows, ordered by OrderDate.",
        starter: "SELECT PONumber, Supplier, OrderDate, ReceivedDate AS Status\nFROM PurchaseOrders\nORDER BY OrderDate;",
        solution: "SELECT PONumber, Supplier, OrderDate, COALESCE(ReceivedDate, 'Open') AS Status\nFROM PurchaseOrders\nWHERE ReceivedDate IS NULL\nORDER BY OrderDate;",
        check: { mustUse: ["COALESCE", "IS NULL"] },
        hints: ["COALESCE(ReceivedDate, 'Open') AS Status", "WHERE ReceivedDate IS NULL"],
      }),
      mcq(
        "`WHERE CustomerKey NOT IN (SELECT CustomerKey FROM Invoices)` returns no rows, although you know some customers have no invoices. Why?",
        ["NOT IN only works on numbers", "The subquery returned a NULL, which makes every NOT IN comparison unknown; use NOT EXISTS or filter out NULLs", "The tables aren't related", "NOT IN needs DISTINCT"],
        1,
        "x NOT IN (1, 2, NULL) can never be proven true. NOT EXISTS checks for matching rows instead, so NULLs don't break it.",
      ),
    ]),
    lesson("Filtering with subqueries", [
      concept(
        "Semi-joins and anti-joins",
        "Often you filter one table by whether **matching rows exist** in another:\n\n- `EXISTS (SELECT 1 FROM … WHERE … = outer.key)`: keep rows that have a match (a semi-join).\n- `NOT EXISTS (…)`: keep rows with **no** match (an anti-join).\n- A **correlated subquery** refers to the outer row, e.g. compare each product with *its own* category's average.\n\nUnlike a JOIN, EXISTS never duplicates rows, however many matches there are.",
        {
          analogy: "Checking a guest list: EXISTS asks \"is this person on the list?\" without caring how many times they're written on it. NOT EXISTS finds the people who aren't on it at all.",
          code: "SELECT c.Customer\nFROM Customer c\nWHERE NOT EXISTS (\n  SELECT 1\n  FROM Sales s\n  JOIN Product p ON p.ProductKey = s.ProductKey\n  WHERE s.CustomerKey = c.CustomerKey AND p.Category = 'Components'\n);",
        },
      ),
      code({
        prompt: "Customers who bought a **Bike in 2024**. Use EXISTS (no join in the outer query, so nobody is duplicated). Return Customer and Country, ordered by Customer.",
        starter: "SELECT c.Customer, c.Country\nFROM Customer c\nJOIN Sales s ON s.CustomerKey = c.CustomerKey\nORDER BY c.Customer;",
        solution:
          "SELECT c.Customer, c.Country\nFROM Customer c\nWHERE EXISTS (\n  SELECT 1\n  FROM Sales s\n  JOIN Product p ON p.ProductKey = s.ProductKey\n  WHERE s.CustomerKey = c.CustomerKey\n    AND p.Category = 'Bikes'\n    AND YEAR(s.OrderDate) = 2024\n)\nORDER BY c.Customer;",
        check: { mustUse: ["EXISTS"] },
        hints: ["WHERE EXISTS (SELECT 1 FROM Sales s JOIN Product p ON … WHERE s.CustomerKey = c.CustomerKey AND …)", "The inner WHERE links to the outer row: s.CustomerKey = c.CustomerKey."],
      }),
      code({
        prompt: "Which customers have **never** bought anything from **Components**? Use NOT EXISTS. Return Customer and City.",
        starter: "SELECT c.Customer, c.City\nFROM Customer c;",
        solution:
          "SELECT c.Customer, c.City\nFROM Customer c\nWHERE NOT EXISTS (\n  SELECT 1\n  FROM Sales s\n  JOIN Product p ON p.ProductKey = s.ProductKey\n  WHERE s.CustomerKey = c.CustomerKey\n    AND p.Category = 'Components'\n);",
        check: { mustUse: ["NOT EXISTS"] },
        hints: ["NOT EXISTS (SELECT 1 FROM Sales s JOIN Product p … WHERE s.CustomerKey = c.CustomerKey AND p.Category = 'Components')"],
        explain: "Only Asha Rao: a cross-sell opportunity, and the same customer RFM flagged as at risk.",
      }),
      code({
        prompt: "Products priced **above their own category's average** price. Use a correlated subquery comparing UnitPrice with AVG(UnitPrice) for the same Category. Return Category, Product and UnitPrice, ordered by Category then UnitPrice descending.",
        starter: "SELECT p.Category, p.Product, p.UnitPrice\nFROM Product p\nWHERE p.UnitPrice > (SELECT AVG(UnitPrice) FROM Product)\nORDER BY p.Category, p.UnitPrice DESC;",
        solution:
          "SELECT p.Category, p.Product, p.UnitPrice\nFROM Product p\nWHERE p.UnitPrice > (\n  SELECT AVG(p2.UnitPrice)\n  FROM Product p2\n  WHERE p2.Category = p.Category\n)\nORDER BY p.Category, p.UnitPrice DESC;",
        check: { mustUse: ["AVG"] },
        hints: ["The starter compares with the average of all products.", "Correlate it: (SELECT AVG(p2.UnitPrice) FROM Product p2 WHERE p2.Category = p.Category)"],
      }),
      concept(
        "The LEFT JOIN filter trap",
        "To find products with **no 2024 sales**, you LEFT JOIN Sales and keep rows where the sale is NULL. But if the year filter goes in **WHERE**, it throws away the NULL rows you were looking for, and the LEFT JOIN quietly becomes an INNER JOIN.\n\nPut conditions on the **right-hand** table in the **ON** clause; keep WHERE for the final test.",
        { code: "SELECT p.Product\nFROM Product p\nLEFT JOIN Sales s\n  ON s.ProductKey = p.ProductKey\n AND YEAR(s.OrderDate) = 2024\nWHERE s.OrderID IS NULL;" },
      ),
      code({
        prompt: "Products with **no sales in 2024**. The starter puts the year filter in WHERE and so finds nothing. Move it into the ON clause. Return Product and Category.",
        starter:
          "SELECT p.Product, p.Category\nFROM Product p\nLEFT JOIN Sales s ON s.ProductKey = p.ProductKey\nWHERE YEAR(s.OrderDate) = 2024\n  AND s.OrderID IS NULL;",
        solution: "SELECT p.Product, p.Category\nFROM Product p\nLEFT JOIN Sales s\n  ON s.ProductKey = p.ProductKey\n AND YEAR(s.OrderDate) = 2024\nWHERE s.OrderID IS NULL;",
        check: { mustUse: ["LEFT JOIN"] },
        hints: ["A row whose OrderID is NULL can't also have YEAR(OrderDate) = 2024, so the WHERE version returns nothing.", "LEFT JOIN Sales s ON s.ProductKey = p.ProductKey AND YEAR(s.OrderDate) = 2024"],
        explain: "Kickstand: the dead-stock item from the inventory story.",
      }),
      match("Match the need to the tool", [
        ["Keep customers who bought X", "EXISTS"],
        ["Keep customers who never bought X", "NOT EXISTS"],
        ["Compare a row with its own group's average", "Correlated subquery"],
        ["Rows in A with no partner in B", "LEFT JOIN … WHERE B.key IS NULL"],
      ]),
    ]),
    lesson("Chaining steps with CTEs", [
      concept(
        "A pipeline of named steps",
        "Hard questions are easier as a chain of small steps. Each `WITH` step (a CTE) reads the one before:\n\n1. **Lines**: one clean row per order line, with Year, Category and Revenue.\n2. **CatYear**: revenue per category for 2023 and 2024.\n3. **Growing**: only the categories whose revenue more than quadrupled.\n4. **Ranked**: products within those categories, ranked by 2024 revenue.\n5. The final SELECT keeps rank 1.\n\nTo debug, change the final SELECT to `SELECT * FROM CatYear` and check one step at a time, like clicking through the Applied Steps in Power Query.",
        {
          analogy: "An assembly line: each station does one job and passes the part along. If the finished product is wrong, you inspect station by station rather than staring at the whole car.",
          code: `WITH\n${LINES},\n${CATYEAR}\nSELECT * FROM CatYear;`,
        },
      ),
      code({
        prompt: "Step 1 and 2 of the chain. `Lines` is written for you. Add **CatYear**: per Category, **Rev2023** and **Rev2024** (conditional sums of Revenue). Return everything from CatYear ordered by Category.",
        starter: `WITH\n${LINES}\nSELECT Category, SUM(Revenue) AS Revenue\nFROM Lines\nGROUP BY Category\nORDER BY Category;`,
        solution: `WITH\n${LINES},\n${CATYEAR}\nSELECT * FROM CatYear\nORDER BY Category;`,
        check: { mustUse: ["WITH", "CASE WHEN"] },
        hints: ["Add a comma after Lines, then CatYear AS ( … ).", "SUM(CASE WHEN Yr = 2023 THEN Revenue ELSE 0 END) AS Rev2023"],
      }),
      code({
        prompt: "Step 3: add **Growing** = categories whose 2024 revenue is more than **4×** their 2023 revenue, with **Growth** = Rev2024 − Rev2023. Return Category and Growth, largest first.",
        starter: `WITH\n${LINES},\n${CATYEAR}\nSELECT * FROM CatYear;`,
        solution: `WITH\n${LINES},\n${CATYEAR},\n${GROWING}\nSELECT Category, Growth\nFROM Growing\nORDER BY Growth DESC;`,
        check: { mustUse: ["WITH"] },
        hints: ["Growing AS (SELECT Category, Rev2024 - Rev2023 AS Growth FROM CatYear WHERE Rev2024 > Rev2023 * 4)", "Every category grew, so 4× is the bar that separates the fastest growers."],
      }),
      code({
        prompt: "The whole chain: for each **growing** category, its **top product by 2024 revenue**. Add **Ranked** (2024 revenue per Category and Product, with RANK() OVER (PARTITION BY Category ORDER BY revenue DESC)), join it to Growing and keep rank 1. Return Category, Product and **Rev2024**, ordered by Rev2024 descending.",
        starter: `WITH\n${LINES},\n${CATYEAR},\n${GROWING}\nSELECT Category, Growth\nFROM Growing;`,
        solution: `WITH\n${LINES},\n${CATYEAR},\n${GROWING},\nRanked AS (\n  SELECT Category, Product, SUM(Revenue) AS Rev2024,\n         RANK() OVER (PARTITION BY Category ORDER BY SUM(Revenue) DESC) AS rnk\n  FROM Lines\n  WHERE Yr = 2024\n  GROUP BY Category, Product\n)\nSELECT r.Category, r.Product, r.Rev2024\nFROM Ranked r\nJOIN Growing g ON g.Category = r.Category\nWHERE r.rnk = 1\nORDER BY r.Rev2024 DESC;`,
        check: { mustUse: ["RANK", "PARTITION BY"] },
        hints: [
          "Ranked AS (SELECT Category, Product, SUM(Revenue) AS Rev2024, RANK() OVER (PARTITION BY Category ORDER BY SUM(Revenue) DESC) AS rnk FROM Lines WHERE Yr = 2024 GROUP BY Category, Product)",
          "Join Ranked to Growing on Category and keep r.rnk = 1.",
          "A window function can't go in WHERE directly; that's why it lives in its own step.",
        ],
      }),
      mcq(
        "Your chained query returns the wrong numbers. What's the quickest way to find the broken step?",
        ["Rewrite it as one big query", "Point the final SELECT at each step in turn (SELECT * FROM CatYear, then Growing…) and check where the numbers first go wrong", "Add DISTINCT everywhere", "Run it again"],
        1,
        "Named steps are inspectable. It's the same habit as clicking through Applied Steps in Power Query.",
      ),
    ]),
    lesson("Multi-statement runs: temp tables and views", [
      concept(
        "Run a query in stages",
        "Sometimes a job is several statements run in order: build a staging table, then query it, maybe several times. Each statement ends with `;` and the **last** one's result is shown.\n\n- `CREATE TEMP TABLE Name AS SELECT …` stores a result for the rest of the run. (In SQL Server the same idea is `SELECT … INTO #Name FROM …`.)\n- `CREATE VIEW Name AS SELECT …` saves a query under a name. In a real database it's the best thing to point Power BI at: reviewed once, reused everywhere, and it folds.\n\nOne rule: a **view can't read a temp table** (in SQL Server or here). A view is permanent and the temp table vanishes when the session ends, so build views on real tables or on other views.\n\nIn this app every Run starts from a fresh copy of the data, so your temporary tables and views never clash.",
        {
          analogy: "Meal prep: chop everything into labelled boxes first (temp tables), then cook several dishes from those boxes without re-chopping.",
          code: `${STAGE}\n\n-- Stage 2: query the staged rows\nSELECT Country, ROUND(SUM(Revenue), 2) AS Revenue\nFROM OrderLines\nWHERE Yr = 2024\nGROUP BY Country\nORDER BY Revenue DESC;`,
        },
      ),
      code({
        prompt: "Chain views. The given `OrderLines` view is stage 1. Create a second **view** `CustomerYear` (Customer, Yr, **Revenue** summed). Then return each customer's **Rev2023**, **Rev2024** and **Growth %** (rounded to 1) from the view, largest growth first.",
        starter: `${VIEW_STAGE}\n\nSELECT * FROM OrderLines;`,
        solution: `${VIEW_STAGE}\n\n-- Stage 2: revenue per customer per year, built on the first view\nCREATE VIEW CustomerYear AS\nSELECT Customer, Yr, SUM(Revenue) AS Revenue\nFROM OrderLines\nGROUP BY Customer, Yr;\n\n-- Stage 3: compare the two years\nSELECT a.Customer,\n       ROUND(a.Revenue, 2) AS Rev2023,\n       ROUND(b.Revenue, 2) AS Rev2024,\n       ROUND((b.Revenue - a.Revenue) * 100.0 / a.Revenue, 1) AS GrowthPct\nFROM CustomerYear a\nJOIN CustomerYear b ON b.Customer = a.Customer AND b.Yr = 2024\nWHERE a.Yr = 2023\nORDER BY GrowthPct DESC;`,
        check: { mustUse: ["CREATE VIEW"] },
        hints: ["CREATE VIEW CustomerYear AS SELECT Customer, Yr, SUM(Revenue) AS Revenue FROM OrderLines GROUP BY Customer, Yr;", "Join the view to itself: one copy for 2023 (a), one for 2024 (b).", "Growth % = (b.Revenue - a.Revenue) * 100.0 / a.Revenue"],
        explain: "Every customer grew. Liam Brown and Oliver Smith grew more than 20× from small 2023 bases, which is why growth % should always be read next to the amounts.",
      }),
      code({
        prompt: "A data-quality run in two statements. First create a temp table **Dupes** of Expenses groups (ExpenseDate, Vendor, Amount) that appear more than once, with **Copies** = COUNT(*). Then return one row with **DuplicateGroups** (count) and **ExtraAmount** = the money double-counted, SUM(Amount × (Copies − 1)).",
        starter: "SELECT ExpenseDate, Vendor, Amount, COUNT(*) AS Copies\nFROM Expenses\nGROUP BY ExpenseDate, Vendor, Amount;",
        solution:
          "CREATE TEMP TABLE Dupes AS\nSELECT ExpenseDate, Vendor, Amount, COUNT(*) AS Copies\nFROM Expenses\nGROUP BY ExpenseDate, Vendor, Amount\nHAVING COUNT(*) > 1;\n\nSELECT COUNT(*) AS DuplicateGroups,\n       ROUND(SUM(Amount * (Copies - 1)), 2) AS ExtraAmount\nFROM Dupes;",
        check: { mustUse: ["CREATE TEMP TABLE", "HAVING"] },
        hints: ["HAVING COUNT(*) > 1 keeps only repeated groups.", "End the first statement with ; then write the summary SELECT FROM Dupes."],
        explain: "One duplicate: the Meta Ads bill of 5 June 2024, entered twice.",
      }),
      mcq(
        "You run `CREATE TEMP TABLE Stage AS …` and then `CREATE VIEW Report AS SELECT … FROM Stage`. What happens?",
        ["It works", "It fails: a permanent view can't depend on a temp table that disappears at the end of the session", "The view copies the temp table", "The temp table becomes permanent"],
        1,
        "Views must be built on objects that outlive them: real tables or other views. Use a temp table for one-off staging inside a run, a view for logic you want to keep.",
      ),
      mcq(
        "Why point Power BI at a database view instead of pasting the SQL into the connector?",
        ["Views are always faster", "A view is defined once in the database, reviewed and reused by every report, and Power Query can keep folding later steps on top of it", "Power BI can't run SQL", "Views store a copy of the data"],
        1,
        "Pasted native SQL is opaque to Power Query, so later steps usually stop folding. A view behaves like a table.",
      ),
    ]),
  ]),
];
