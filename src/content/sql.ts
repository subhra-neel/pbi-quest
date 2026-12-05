import { arrange, buildCourse, code, concept, fill, lesson, match, mcq, unit } from "./types";
import { sqlBusinessUnits } from "./sql-business";
import { sqlAdvancedUnits } from "./sql-advanced";
import { sqlChainingUnits } from "./sql-chaining";

export const sql = buildCourse(
  {
    lang: "sql",
    name: "SQL",
    short: "SQL",
    tagline: "Query source databases and write native queries that fold.",
    where: "Get data → SQL Server → Advanced options → SQL statement (and in views your team builds).",
  },
  [
    unit("SELECT basics", "Pick columns, filter rows, sort, and take the top N.", [
      lesson("Your first query", [
        concept(
          "SELECT … FROM …",
          "A query asks a table for columns: `SELECT Product, UnitPrice FROM Product;`. `SELECT *` means all columns. SQL keywords aren't case-sensitive, but writing them in capitals makes queries easy to read.",
          {
            analogy: "SELECT is a waiter's order pad: FROM says which kitchen, SELECT lists the dishes you want brought out.",
            code: "SELECT Product, Category, UnitPrice\nFROM Product;",
          },
        ),
        code({
          prompt: "Return the Customer and City columns from Customer.",
          starter: "SELECT \nFROM Customer;",
          solution: "SELECT Customer, City\nFROM Customer;",
          hints: ["List the columns separated by commas."],
        }),
        code({
          prompt: "Return every column of the Product table.",
          starter: "",
          solution: "SELECT * FROM Product;",
          hints: ["SELECT * FROM ..."],
        }),
        mcq("Which clause names the table?", ["SELECT", "FROM", "WHERE", "ORDER BY"], 1, "FROM names the table to read from; SELECT then picks which columns to show. Think of FROM as choosing the filing cabinet and SELECT as choosing which folders to take out."),
        concept("Calculated columns & aliases", "You can compute in SELECT and name the result with `AS`: `SELECT OrderID, Quantity * UnitPrice AS Revenue FROM Sales;`", {
          code: "SELECT OrderID, Quantity * UnitPrice AS Revenue\nFROM Sales;",
        }),
        code({
          prompt: "Return Product and **Margin** (UnitPrice − UnitCost) from Product.",
          starter: "SELECT Product, \nFROM Product;",
          solution: "SELECT Product, UnitPrice - UnitCost AS Margin\nFROM Product;",
          hints: ["UnitPrice - UnitCost AS Margin"],
        }),
      ]),
      lesson("Filtering with WHERE", [
        concept("WHERE", "`WHERE` keeps rows that match a condition. Text goes in single quotes. Combine with AND / OR, use IN for lists and BETWEEN for ranges.", {
          analogy: "WHERE is the filter dropdown in Excel — only rows that pass are shown.",
          code: "SELECT * FROM Sales\nWHERE Channel = 'Online' AND Quantity >= 3;",
        }),
        code({
          prompt: "Return all Product rows in the 'Bikes' category.",
          starter: "SELECT * FROM Product\nWHERE ",
          solution: "SELECT * FROM Product\nWHERE Category = 'Bikes';",
          hints: ["Text values go in single quotes: 'Bikes'"],
        }),
        code({
          prompt: "Return Customer rows from India or Germany (use IN).",
          starter: "SELECT * FROM Customer\nWHERE ",
          solution: "SELECT * FROM Customer\nWHERE Country IN ('India', 'Germany');",
          check: { mustUse: ["IN"] },
          hints: ["Country IN ('India', 'Germany')"],
        }),
        code({
          prompt: "Return OrderID, OrderDate and Quantity for orders placed in March 2024 (dates are text like '2024-03-15').",
          starter: "SELECT OrderID, OrderDate, Quantity\nFROM Sales\nWHERE ",
          solution: "SELECT OrderID, OrderDate, Quantity\nFROM Sales\nWHERE OrderDate BETWEEN '2024-03-01' AND '2024-03-31';",
          hints: ["BETWEEN '2024-03-01' AND '2024-03-31' (inclusive)."],
        }),
        mcq("Which finds products whose name contains 'Bike'?", ["WHERE Product = 'Bike'", "WHERE Product LIKE '%Bike%'", "WHERE Product IN 'Bike'", "WHERE Product CONTAINS 'Bike'"], 1, "In LIKE, % stands for any run of characters (including none), so '%Bike%' matches 'Bike' anywhere in the name. '%Bike' only matches names ending in Bike, and _ matches exactly one character."),
      ]),
      lesson("Sorting and TOP", [
        concept("ORDER BY and TOP", "`ORDER BY col DESC` sorts. In SQL Server, `SELECT TOP 5 …` returns the first 5 rows (other databases use `LIMIT 5`). This practice engine accepts both.", {
          code: "SELECT TOP 3 Product, UnitPrice\nFROM Product\nORDER BY UnitPrice DESC;",
        }),
        code({
          prompt: "Return the 3 most expensive products (Product, UnitPrice), most expensive first.",
          starter: "SELECT \nFROM Product\nORDER BY ",
          solution: "SELECT TOP 3 Product, UnitPrice\nFROM Product\nORDER BY UnitPrice DESC;",
          hints: ["SELECT TOP 3 … ORDER BY UnitPrice DESC"],
        }),
        code({
          prompt: "Return all customers sorted by Country, then Customer name.",
          starter: "SELECT * FROM Customer\nORDER BY ",
          solution: "SELECT * FROM Customer\nORDER BY Country, Customer;",
          hints: ["List both columns in ORDER BY."],
        }),
        arrange("Put the clauses in the order SQL requires.", ["SELECT Product", "FROM Product", "WHERE UnitPrice > 50", "ORDER BY UnitPrice"], ["GROUP BY Product"], "SQL clauses must be written in this order: SELECT → FROM → WHERE → GROUP BY → HAVING → ORDER BY. The database runs them in a different order (FROM, then WHERE, then GROUP BY, HAVING, SELECT and finally ORDER BY), which is why a SELECT alias can be used in ORDER BY but not in WHERE."),
      ]),
    ]),
    unit("Aggregation", "Summarise with GROUP BY and filter groups with HAVING.", [
      lesson("Aggregate functions", [
        match("Match the aggregate.", [
          ["COUNT(*)", "Number of rows"],
          ["SUM(Quantity)", "Total of a column"],
          ["AVG(UnitPrice)", "Average"],
          ["COUNT(DISTINCT CustomerKey)", "Number of different customers"],
        ]),
        code({
          prompt: "Return one row with **Lines** = number of Sales rows and **Units** = total Quantity.",
          starter: "SELECT \nFROM Sales;",
          solution: "SELECT COUNT(*) AS Lines, SUM(Quantity) AS Units\nFROM Sales;",
          hints: ["COUNT(*) AS Lines, SUM(Quantity) AS Units"],
        }),
        code({
          prompt: "How many different customers have bought something? Return **Buyers**.",
          starter: "SELECT \nFROM Sales;",
          solution: "SELECT COUNT(DISTINCT CustomerKey) AS Buyers\nFROM Sales;",
          hints: ["COUNT(DISTINCT ...)"],
        }),
      ]),
      lesson("GROUP BY", [
        concept("One row per group", "`GROUP BY Channel` collapses rows into one per channel; aggregates in SELECT are computed per group. Every non-aggregated column in SELECT must be in GROUP BY.", {
          analogy: "GROUP BY is the same envelope trick as Power Query's Group By: sort receipts by shop, then total each envelope.",
          code: "SELECT Channel, SUM(Quantity) AS Units\nFROM Sales\nGROUP BY Channel;",
        }),
        code({
          prompt: "Return each Channel with **Revenue** = SUM(Quantity × UnitPrice).",
          starter: "SELECT Channel, \nFROM Sales\nGROUP BY ",
          solution: "SELECT Channel, SUM(Quantity * UnitPrice) AS Revenue\nFROM Sales\nGROUP BY Channel;",
          check: { mustUse: ["GROUP BY"] },
          hints: ["SUM(Quantity * UnitPrice) AS Revenue … GROUP BY Channel"],
        }),
        code({
          prompt: "Return each Category with **Products** = number of products and **AvgPrice** = average UnitPrice, from Product.",
          starter: "",
          solution: "SELECT Category, COUNT(*) AS Products, AVG(UnitPrice) AS AvgPrice\nFROM Product\nGROUP BY Category;",
          hints: ["GROUP BY Category"],
        }),
        mcq("What's wrong with: SELECT Channel, CustomerKey, SUM(Quantity) FROM Sales GROUP BY Channel;", ["Nothing", "CustomerKey is neither grouped nor aggregated", "SUM needs DISTINCT", "GROUP BY must come before FROM"], 1, "Each group has many CustomerKeys — which one should it show?"),
      ]),
      lesson("HAVING", [
        concept("Filter groups", "`WHERE` filters rows *before* grouping; `HAVING` filters groups *after*. Aggregates can only be tested in HAVING.", {
          code: "SELECT CustomerKey, COUNT(*) AS Lines\nFROM Sales\nGROUP BY CustomerKey\nHAVING COUNT(*) >= 40;",
        }),
        code({
          prompt: "Return ProductKey and **Units** for products that sold more than 50 units in total.",
          starter: "SELECT ProductKey, SUM(Quantity) AS Units\nFROM Sales\nGROUP BY ProductKey\n",
          solution: "SELECT ProductKey, SUM(Quantity) AS Units\nFROM Sales\nGROUP BY ProductKey\nHAVING SUM(Quantity) > 50;",
          check: { mustUse: ["HAVING"] },
          hints: ["HAVING SUM(Quantity) > 50"],
        }),
        code({
          prompt: "For Online orders only, return CustomerKey and **Lines** for customers with at least 20 online lines.",
          starter: "",
          solution: "SELECT CustomerKey, COUNT(*) AS Lines\nFROM Sales\nWHERE Channel = 'Online'\nGROUP BY CustomerKey\nHAVING COUNT(*) >= 20;",
          hints: ["WHERE for the channel, HAVING for the count."],
        }),
        fill("Complete.", "SELECT Channel, AVG(Quantity) AS AvgQty\nFROM Sales\n___ Channel\n___ AVG(Quantity) > 2;", ["GROUP BY", "HAVING"], "GROUP BY Channel makes one group per channel; HAVING then keeps only groups whose average is above 2. WHERE couldn't do this because it runs before grouping, when the averages don't exist yet.", ["GROUP BY", "HAVING", "WHERE", "ORDER BY"]),
      ]),
    ]),
    unit("Joins", "Combine tables on keys — the SQL version of relationships and merges.", [
      lesson("INNER JOIN", [
        concept(
          "Matching rows",
          "`FROM Sales s JOIN Product p ON s.ProductKey = p.ProductKey` pairs each sale with its product. `s` and `p` are aliases. An INNER JOIN keeps only rows that match on both sides.",
          {
            analogy: "A join is a zipper: each tooth on the Sales side locks onto the matching tooth on the Product side.",
            code: "SELECT s.OrderID, p.Product, s.Quantity\nFROM Sales s\nJOIN Product p ON s.ProductKey = p.ProductKey;",
          },
        ),
        code({
          prompt: "Return each Category with **Units** = total quantity sold (join Sales to Product).",
          starter: "SELECT p.Category, SUM(s.Quantity) AS Units\nFROM Sales s\n",
          solution: "SELECT p.Category, SUM(s.Quantity) AS Units\nFROM Sales s\nJOIN Product p ON s.ProductKey = p.ProductKey\nGROUP BY p.Category;",
          check: { mustUse: ["JOIN"] },
          hints: ["JOIN Product p ON s.ProductKey = p.ProductKey"],
        }),
        code({
          prompt: "Return each Country with **Revenue** (quantity × unit price), highest first.",
          starter: "",
          solution: "SELECT c.Country, SUM(s.Quantity * s.UnitPrice) AS Revenue\nFROM Sales s\nJOIN Customer c ON s.CustomerKey = c.CustomerKey\nGROUP BY c.Country\nORDER BY Revenue DESC;",
          hints: ["Join Customer on CustomerKey, group by Country, order by Revenue DESC."],
        }),
      ]),
      lesson("LEFT JOIN", [
        concept("Keep everything on the left", "A **LEFT JOIN** keeps every row from the left table; unmatched right-side columns are NULL. `WHERE right.key IS NULL` finds rows with no match.", {
          code: "SELECT p.Product\nFROM Product p\nLEFT JOIN Sales s ON s.ProductKey = p.ProductKey\nWHERE s.OrderID IS NULL;",
        }),
        code({
          prompt: "Find products that have never been sold (return Product).",
          starter: "SELECT p.Product\nFROM Product p\n",
          solution: "SELECT p.Product\nFROM Product p\nLEFT JOIN Sales s ON s.ProductKey = p.ProductKey\nWHERE s.OrderID IS NULL;",
          check: { mustUse: ["LEFT JOIN"] },
          hints: ["LEFT JOIN, then WHERE s.OrderID IS NULL"],
        }),
        code({
          prompt: "Return every product with **Lines** = number of sales rows (0 for unsold), sorted by Product.",
          starter: "",
          solution: "SELECT p.Product, COUNT(s.OrderID) AS Lines\nFROM Product p\nLEFT JOIN Sales s ON s.ProductKey = p.ProductKey\nGROUP BY p.Product\nORDER BY p.Product;",
          hints: ["COUNT(s.OrderID) counts only matched rows, so unsold products get 0."],
        }),
        mcq("COUNT(*) vs COUNT(s.OrderID) after a LEFT JOIN — for an unsold product…", ["Both give 0", "COUNT(*) gives 1, COUNT(s.OrderID) gives 0", "Both give 1", "Both give NULL"], 1, "COUNT(*) counts the row itself (there is one, with NULLs); COUNT(col) skips NULLs."),
      ]),
      lesson("Joining three tables", [
        code({
          prompt: "Return Country, Category and **Units** for every combination that has sales, sorted by Country then Category.",
          starter: "SELECT c.Country, p.Category, SUM(s.Quantity) AS Units\nFROM Sales s\n",
          solution: "SELECT c.Country, p.Category, SUM(s.Quantity) AS Units\nFROM Sales s\nJOIN Product p ON s.ProductKey = p.ProductKey\nJOIN Customer c ON s.CustomerKey = c.CustomerKey\nGROUP BY c.Country, p.Category\nORDER BY c.Country, p.Category;",
          hints: ["Two JOINs, group by both columns."],
        }),
        mcq(
          "You join Sales (360 rows) to Product on ProductKey. How many rows can the INNER JOIN return at most?",
          ["13", "360 — each sale matches exactly one product", "360 × 13", "373"],
          1,
          "Joining many → one never multiplies rows. Joining on a non-unique key does — watch out for that 'fan-out'.",
        ),
        match("Match the join to its Power Query equivalent.", [
          ["INNER JOIN", "JoinKind.Inner"],
          ["LEFT JOIN", "JoinKind.LeftOuter"],
          ["FULL OUTER JOIN", "JoinKind.FullOuter"],
          ["LEFT JOIN … WHERE b.key IS NULL", "JoinKind.LeftAnti"],
        ]),
      ]),
    ]),
    unit("CASE, functions & dates", "Conditional logic and date handling in SQL.", [
      lesson("CASE WHEN", [
        concept("CASE", "`CASE WHEN cond THEN x WHEN cond2 THEN y ELSE z END` returns a value per row — SQL's IF / SWITCH.", {
          code: "SELECT Product,\n  CASE WHEN UnitPrice >= 500 THEN 'Premium'\n       WHEN UnitPrice >= 50 THEN 'Mid'\n       ELSE 'Budget' END AS Band\nFROM Product;",
        }),
        code({
          prompt: "Return Product and **Band**: 'Premium' (UnitPrice ≥ 500), 'Mid' (≥ 50), else 'Budget'.",
          starter: "SELECT Product,\n  CASE \n  END AS Band\nFROM Product;",
          solution: "SELECT Product,\n  CASE WHEN UnitPrice >= 500 THEN 'Premium'\n       WHEN UnitPrice >= 50 THEN 'Mid'\n       ELSE 'Budget' END AS Band\nFROM Product;",
          check: { mustUse: ["CASE"] },
          hints: ["Test the highest band first."],
        }),
        code({
          prompt: "Count sales lines by size: **Size** = 'Bulk' when Quantity ≥ 3 else 'Single', with **Lines** per size.",
          starter: "",
          solution: "SELECT CASE WHEN Quantity >= 3 THEN 'Bulk' ELSE 'Single' END AS Size, COUNT(*) AS Lines\nFROM Sales\nGROUP BY CASE WHEN Quantity >= 3 THEN 'Bulk' ELSE 'Single' END;",
          hints: ["You can GROUP BY the same CASE expression."],
        }),
      ]),
      lesson("Dates", [
        concept("YEAR(), MONTH(), DATEDIFF()", "SQL Server date functions work here: `YEAR(OrderDate)`, `MONTH(OrderDate)`, `DATEDIFF(day, OrderDate, ShipDate)`.", {
          code: "SELECT YEAR(OrderDate) AS Yr, SUM(Quantity) AS Units\nFROM Sales\nGROUP BY YEAR(OrderDate);",
        }),
        code({
          prompt: "Return **Yr** and **Revenue** per year.",
          starter: "",
          solution: "SELECT YEAR(OrderDate) AS Yr, SUM(Quantity * UnitPrice) AS Revenue\nFROM Sales\nGROUP BY YEAR(OrderDate);",
          check: { mustUse: ["YEAR"] },
          hints: ["GROUP BY YEAR(OrderDate)"],
        }),
        code({
          prompt: "Return Channel and **AvgShipDays** = average of DATEDIFF(day, OrderDate, ShipDate).",
          starter: "",
          solution: "SELECT Channel, AVG(DATEDIFF(day, OrderDate, ShipDate)) AS AvgShipDays\nFROM Sales\nGROUP BY Channel;",
          hints: ["AVG(DATEDIFF(day, OrderDate, ShipDate))"],
        }),
        code({
          prompt: "Return **Yr**, **Mon** and **Units** for 2024 only, sorted by month.",
          starter: "",
          solution: "SELECT YEAR(OrderDate) AS Yr, MONTH(OrderDate) AS Mon, SUM(Quantity) AS Units\nFROM Sales\nWHERE YEAR(OrderDate) = 2024\nGROUP BY YEAR(OrderDate), MONTH(OrderDate)\nORDER BY Mon;",
          hints: ["Filter with WHERE YEAR(OrderDate) = 2024."],
        }),
      ]),
    ]),
    unit("Subqueries & CTEs", "Queries inside queries, and readable WITH blocks.", [
      lesson("Subqueries", [
        concept("A query as a value", "A subquery in parentheses can stand in for a value: `WHERE UnitPrice > (SELECT AVG(UnitPrice) FROM Product)`.", {
          analogy: "A subquery is asking a colleague a quick question mid-sentence, then finishing your sentence with their answer.",
          code: "SELECT Product, UnitPrice\nFROM Product\nWHERE UnitPrice > (SELECT AVG(UnitPrice) FROM Product);",
        }),
        code({
          prompt: "Return Product and UnitPrice of products priced above the average price.",
          starter: "SELECT Product, UnitPrice\nFROM Product\nWHERE ",
          solution: "SELECT Product, UnitPrice\nFROM Product\nWHERE UnitPrice > (SELECT AVG(UnitPrice) FROM Product);",
          hints: ["(SELECT AVG(UnitPrice) FROM Product)"],
        }),
        code({
          prompt: "Return customers (Customer, Country) who have at least one Store order, using IN with a subquery.",
          starter: "",
          solution: "SELECT Customer, Country\nFROM Customer\nWHERE CustomerKey IN (SELECT CustomerKey FROM Sales WHERE Channel = 'Store');",
          hints: ["WHERE CustomerKey IN (SELECT CustomerKey FROM Sales WHERE …)"],
        }),
      ]),
      lesson("Common table expressions", [
        concept("WITH … AS", "A CTE names a subquery up front so the main query reads top to bottom — very much like Power Query steps.", {
          code: "WITH ProductSales AS (\n  SELECT ProductKey, SUM(Quantity * UnitPrice) AS Revenue\n  FROM Sales\n  GROUP BY ProductKey\n)\nSELECT p.Product, ps.Revenue\nFROM ProductSales ps\nJOIN Product p ON p.ProductKey = ps.ProductKey;",
        }),
        code({
          prompt: "Using a CTE of revenue per product, return Product and Revenue for products with Revenue above 5000, highest first.",
          starter: "WITH ProductSales AS (\n  \n)\nSELECT ",
          solution: "WITH ProductSales AS (\n  SELECT ProductKey, SUM(Quantity * UnitPrice) AS Revenue\n  FROM Sales\n  GROUP BY ProductKey\n)\nSELECT p.Product, ps.Revenue\nFROM ProductSales ps\nJOIN Product p ON p.ProductKey = ps.ProductKey\nWHERE ps.Revenue > 5000\nORDER BY ps.Revenue DESC;",
          check: { mustUse: ["WITH"] },
          hints: ["Define the CTE, then join it to Product."],
        }),
        mcq("Main benefit of a CTE over a nested subquery?", ["It's always faster", "Readability: you name each step and read top to bottom", "It stores data permanently", "It's required for joins"], 1, "The database usually runs a CTE and the equivalent subquery the same way, so speed is rarely the reason. The win is clarity: each step has a name and you read top to bottom, like Applied Steps in Power Query, instead of from the innermost bracket outwards."),
      ]),
    ]),
    unit("Window functions", "Rankings, running totals and comparisons without collapsing rows.", [
      lesson("ROW_NUMBER and RANK", [
        concept(
          "OVER (…)",
          "A window function computes across related rows but keeps every row. `RANK() OVER (ORDER BY UnitPrice DESC)` ranks products by price. `PARTITION BY` restarts the calculation for each group.",
          {
            analogy: "GROUP BY folds the rows into envelopes. A window function leaves every row out on the table and just writes a note on each one ('3rd most expensive in its category').",
            code: "SELECT Product, Category, UnitPrice,\n  RANK() OVER (PARTITION BY Category ORDER BY UnitPrice DESC) AS PriceRank\nFROM Product;",
          },
        ),
        code({
          prompt: "Return Product, Category, UnitPrice and **PriceRank** within each category (most expensive = 1).",
          starter: "SELECT Product, Category, UnitPrice,\n  \nFROM Product;",
          solution: "SELECT Product, Category, UnitPrice,\n  RANK() OVER (PARTITION BY Category ORDER BY UnitPrice DESC) AS PriceRank\nFROM Product;",
          check: { mustUse: ["OVER"] },
          hints: ["RANK() OVER (PARTITION BY Category ORDER BY UnitPrice DESC)"],
        }),
        code({
          prompt: "Return the most expensive product per category (Category, Product, UnitPrice) using ROW_NUMBER in a CTE.",
          starter: "WITH Ranked AS (\n  \n)\nSELECT Category, Product, UnitPrice\nFROM Ranked\nWHERE ",
          solution: "WITH Ranked AS (\n  SELECT Category, Product, UnitPrice,\n    ROW_NUMBER() OVER (PARTITION BY Category ORDER BY UnitPrice DESC) AS rn\n  FROM Product\n)\nSELECT Category, Product, UnitPrice\nFROM Ranked\nWHERE rn = 1;",
          hints: ["Number rows per category, keep rn = 1."],
        }),
      ]),
      lesson("Running totals and LAG", [
        concept("SUM() OVER and LAG()", "`SUM(x) OVER (ORDER BY d)` is a running total. `LAG(x) OVER (ORDER BY d)` reads the previous row's value — perfect for month-over-month changes.", {
          code: "WITH M AS (\n  SELECT MONTH(OrderDate) AS Mon, SUM(Quantity) AS Units\n  FROM Sales WHERE YEAR(OrderDate) = 2024\n  GROUP BY MONTH(OrderDate)\n)\nSELECT Mon, Units, SUM(Units) OVER (ORDER BY Mon) AS RunningUnits\nFROM M;",
        }),
        code({
          prompt: "For 2024, return Mon, Units and **RunningUnits** (running total by month), sorted by month.",
          starter: "WITH M AS (\n  SELECT MONTH(OrderDate) AS Mon, SUM(Quantity) AS Units\n  FROM Sales WHERE YEAR(OrderDate) = 2024\n  GROUP BY MONTH(OrderDate)\n)\nSELECT ",
          solution: "WITH M AS (\n  SELECT MONTH(OrderDate) AS Mon, SUM(Quantity) AS Units\n  FROM Sales WHERE YEAR(OrderDate) = 2024\n  GROUP BY MONTH(OrderDate)\n)\nSELECT Mon, Units, SUM(Units) OVER (ORDER BY Mon) AS RunningUnits\nFROM M\nORDER BY Mon;",
          hints: ["SUM(Units) OVER (ORDER BY Mon)"],
        }),
        code({
          prompt: "For 2024, return Mon, Units and **PrevUnits** (previous month's units via LAG), sorted by month.",
          starter: "WITH M AS (\n  SELECT MONTH(OrderDate) AS Mon, SUM(Quantity) AS Units\n  FROM Sales WHERE YEAR(OrderDate) = 2024\n  GROUP BY MONTH(OrderDate)\n)\nSELECT ",
          solution: "WITH M AS (\n  SELECT MONTH(OrderDate) AS Mon, SUM(Quantity) AS Units\n  FROM Sales WHERE YEAR(OrderDate) = 2024\n  GROUP BY MONTH(OrderDate)\n)\nSELECT Mon, Units, LAG(Units) OVER (ORDER BY Mon) AS PrevUnits\nFROM M\nORDER BY Mon;",
          check: { mustUse: ["LAG"] },
          hints: ["LAG(Units) OVER (ORDER BY Mon)"],
        }),
      ]),
    ]),
    unit("SQL for Power BI", "Write source queries that shape a clean star schema — and keep folding.", [
      lesson("Shaping a fact table", [
        concept(
          "Push work to the source",
          "When you connect Power BI to SQL Server, filtering and joining in SQL (or in Power Query steps that **fold** back to SQL) means less data travels and refreshes are faster. Shape facts narrow: keys, dates and numbers.",
          {
            analogy: "Query folding is ordering a meal pre-cut by the kitchen instead of carrying the whole cow home and butchering it on your table.",
          },
        ),
        code({
          prompt: "Write a fact query: OrderID, OrderDate, ProductKey, CustomerKey and **NetAmount** = Quantity × UnitPrice × (1 − Discount), for 2024 only.",
          starter: "SELECT \nFROM Sales\nWHERE ",
          solution: "SELECT OrderID, OrderDate, ProductKey, CustomerKey,\n  Quantity * UnitPrice * (1 - Discount) AS NetAmount\nFROM Sales\nWHERE YEAR(OrderDate) = 2024;",
          hints: ["Compute NetAmount in SELECT; filter the year in WHERE."],
        }),
        mcq("Which Power Query step usually breaks query folding against SQL Server?", ["Filtering rows", "Removing columns", "Adding an Index column", "Renaming columns"], 2, "Index columns (and many custom functions) can't be translated to SQL, so later steps run in Power BI's engine."),
        mcq("How can you check whether a step folds?", ["Right-click the step → View Native Query", "It always folds", "Look at the column icons", "Press F5"], 0, "If View Native Query is available (not greyed out), the step folds."),
      ]),
      lesson("Building a dimension", [
        code({
          prompt: "Build a Product dimension: ProductKey, Product, Category and **PriceBand** ('Premium' ≥ 500, 'Mid' ≥ 50, else 'Budget').",
          starter: "",
          solution: "SELECT ProductKey, Product, Category,\n  CASE WHEN UnitPrice >= 500 THEN 'Premium' WHEN UnitPrice >= 50 THEN 'Mid' ELSE 'Budget' END AS PriceBand\nFROM Product;",
          hints: ["Reuse the CASE from earlier."],
        }),
        code({
          prompt: "Build a customer dimension with **FirstOrder** = each customer's earliest OrderDate (Customer, Country, FirstOrder), sorted by FirstOrder.",
          starter: "",
          solution: "SELECT c.Customer, c.Country, MIN(s.OrderDate) AS FirstOrder\nFROM Customer c\nJOIN Sales s ON s.CustomerKey = c.CustomerKey\nGROUP BY c.Customer, c.Country\nORDER BY FirstOrder;",
          hints: ["MIN(s.OrderDate) per customer."],
        }),
        fill("A star schema has ___ tables (numbers, keys) surrounded by ___ tables (descriptions).", "___ / ___", ["fact", "dimension"], "Fact tables hold events (one row per sale, with numbers and keys); dimension tables describe the who, what and when (Product, Customer, Date). Filters flow from the dimensions to the fact, the star shape Power BI is built for.", ["fact", "dimension", "bridge", "staging"]),
      ]),
    ]),
    ...sqlBusinessUnits,
    ...sqlAdvancedUnits,
    ...sqlChainingUnits,
  ],
);
