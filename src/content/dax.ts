import { arrange, buildCourse, code, concept, fill, lesson, match, mcq, unit } from "./types";
import type { CheckSpec } from "@/lib/engines/types";
import { daxBusinessUnits } from "./dax-business";
import { daxAdvancedUnits } from "./dax-advanced";
import { daxModernUnits } from "./dax-modern";
import { daxPresentUnits } from "./dax-present";

const by = (measures: string[], rows: string[], extra: Partial<CheckSpec> & { slicers?: { column: string; values: (string | number | boolean)[] }[]; total?: boolean } = {}): CheckSpec => {
  const { slicers, total, ...rest } = extra;
  return { dax: { mode: "measure", measures, rows, slicers, total }, ...rest };
};
const col = (column: string, extra: Partial<CheckSpec> = {}): CheckSpec => ({ dax: { mode: "column", column }, ...extra });
const query = (extra: Partial<CheckSpec> = {}): CheckSpec => ({ dax: { mode: "query" }, ...extra });

const TS = "Total Sales = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])";
const TC = "Total Cost = SUMX(Sales, Sales[Quantity] * RELATED(Product[UnitCost]))";

export const dax = buildCourse(
  {
    lang: "dax",
    name: "DAX",
    short: "DAX",
    tagline: "Measures, filter context and time intelligence — the language of the Power BI model.",
    where: "Modeling → New measure / New column, and the DAX query view.",
  },
  [
    // ------------------------------------------------------------------ U1
    unit("Measures: your first calculations", "Write measures that recalculate for every cell of a visual.", [
      lesson("What is a measure?", [
        concept(
          "A measure is a live formula",
          "A **measure** is a formula stored in the model. It has no value of its own until a visual asks for one. Put it in a table by Category and it calculates once per category, plus once for the total.\n\nYou write it as `Name = expression`, for example `Total Quantity = SUM(Sales[Quantity])`. Columns are always written `Table[Column]`.",
          {
            analogy: "A measure is like a thermometer. It doesn't store a temperature — it reads whatever room you carry it into. Each cell of a visual is a different room.",
            code: "Total Quantity = SUM(Sales[Quantity])",
          },
        ),
        mcq(
          "You put Total Quantity in a table with Product[Category] on rows. How many times is the measure calculated?",
          ["Once, and the result is copied", "Once per category row, plus once for the total", "Once per row of the Sales table", "Only when you refresh the data"],
          1,
          "Every cell is its own evaluation. 4 categories + 1 total = 5 evaluations.",
        ),
        fill("Complete the measure that adds up all quantities.", "Total Quantity = ___(Sales[___])", ["SUM", "Quantity"], "SUM takes one column and adds up the values that are visible in the current filter context, so the same measure gives a different total on each row of a visual. To add up an expression (like Quantity \u00d7 Price) you need the iterator SUMX instead.", ["SUM", "COUNT", "Quantity", "Sales", "OrderID"]),
        code({
          prompt: "Create a measure named **Total Quantity** that sums Sales[Quantity]. It will be shown by Product[Category].",
          starter: "Total Quantity = ",
          solution: "Total Quantity = SUM(Sales[Quantity])",
          check: by(["Total Quantity"], ["Product[Category]"]),
          hints: ["Use SUM with the column written as Sales[Quantity].", "Total Quantity = SUM(Sales[Quantity])"],
        }),
        concept("Counting rows", "`COUNTROWS(Sales)` counts the rows of a table that survive the current filters. Because every row of Sales is one order line, it's the natural **Orders** measure.", {
          analogy: "COUNTROWS is a turnstile counter: it doesn't care what's in each row, only how many rows walk through.",
          code: "Order Lines = COUNTROWS(Sales)",
        }),
        code({
          prompt: "Create **Order Lines** = the number of rows in Sales. It will be shown by Sales[Channel].",
          starter: "Order Lines = ",
          solution: "Order Lines = COUNTROWS(Sales)",
          check: by(["Order Lines"], ["Sales[Channel]"]),
          hints: ["COUNTROWS takes a table, not a column.", "Order Lines = COUNTROWS(Sales)"],
        }),
      ]),
      lesson("The aggregation toolkit", [
        match("Match each function to what it returns.", [
          ["SUM", "Adds up a column"],
          ["AVERAGE", "Mean of a column"],
          ["DISTINCTCOUNT", "Number of different values"],
          ["COUNTROWS", "Number of rows in a table"],
          ["MAX", "Largest value in a column"],
        ]),
        mcq(
          "Which measure tells you how many **different customers** bought something?",
          ["COUNTROWS(Customer)", "COUNT(Sales[CustomerKey])", "DISTINCTCOUNT(Sales[CustomerKey])", "SUM(Sales[CustomerKey])"],
          2,
          "Each customer appears on many sales rows. DISTINCTCOUNT counts each key once. COUNTROWS(Customer) would count all customers, buyers or not.",
        ),
        code({
          prompt: "Create **Customers** = the number of distinct customers in Sales. Shown by Customer[Country].",
          starter: "Customers = ",
          solution: "Customers = DISTINCTCOUNT(Sales[CustomerKey])",
          check: by(["Customers"], ["Customer[Country]"]),
          hints: ["Count distinct values of Sales[CustomerKey]."],
        }),
        code({
          prompt: "Create **Avg Unit Price** = the average of Sales[UnitPrice]. Shown by Product[Category].",
          starter: "Avg Unit Price = ",
          solution: "Avg Unit Price = AVERAGE(Sales[UnitPrice])",
          check: by(["Avg Unit Price"], ["Product[Category]"]),
          hints: ["AVERAGE works just like SUM."],
        }),
        mcq(
          "The Kickstand product has never been sold. What does Total Quantity show for it?",
          ["0", "BLANK (the row disappears from the visual)", "An error", "The average of other products"],
          1,
          "SUM over zero rows returns BLANK, and visuals hide rows where every measure is BLANK. That's why unsold products vanish.",
        ),
        code({
          prompt: "Create **Biggest Order Qty** = the largest Sales[Quantity]. Shown by Sales[Channel].",
          starter: "Biggest Order Qty = ",
          solution: "Biggest Order Qty = MAX(Sales[Quantity])",
          check: by(["Biggest Order Qty"], ["Sales[Channel]"]),
          hints: ["MAX(column)"],
        }),
      ]),
      lesson("Measures that use measures", [
        concept(
          "Build on what you have",
          "Measures can reference other measures with just their name in square brackets: `[Total Quantity]`. For division, use **DIVIDE(a, b)** — it returns BLANK instead of an error when b is zero or blank.",
          {
            analogy: "Measures are Lego bricks. Build small reliable ones (Total Quantity, Order Lines), then snap them together into bigger ones (Qty per Order).",
            code: "Total Quantity = SUM(Sales[Quantity])\nOrder Lines = COUNTROWS(Sales)\nQty per Line = DIVIDE([Total Quantity], [Order Lines])",
          },
        ),
        arrange("Arrange the tokens into a safe average measure.", ["Qty per Line", "=", "DIVIDE(", "[Total Quantity]", ",", "[Order Lines]", ")"], ["/", "SUM("], "DIVIDE(numerator, denominator) protects against division by zero."),
        mcq(
          "Why prefer DIVIDE([A], [B]) over [A] / [B]?",
          ["It's faster to type", "It returns BLANK instead of an error when [B] is 0 or blank", "It rounds the result", "It ignores filters"],
          1,
          "In a visual some cells will have zero denominators. DIVIDE keeps those cells clean.",
        ),
        code({
          prompt: "Define **Total Quantity**, **Order Lines**, and **Qty per Line** (= Total Quantity ÷ Order Lines, using DIVIDE). Shown by Product[Category].",
          starter: "Total Quantity = SUM(Sales[Quantity])\nOrder Lines = COUNTROWS(Sales)\nQty per Line = ",
          solution: "Total Quantity = SUM(Sales[Quantity])\nOrder Lines = COUNTROWS(Sales)\nQty per Line = DIVIDE([Total Quantity], [Order Lines])",
          check: by(["Qty per Line"], ["Product[Category]"], { mustUse: ["DIVIDE"] }),
          hints: ["Reference the other measures in square brackets.", "Qty per Line = DIVIDE([Total Quantity], [Order Lines])"],
        }),
        mcq(
          "Look at the Total row of Qty per Line. How is it calculated?",
          ["Average of the four category values", "Sum of the four category values", "Total Quantity of all rows ÷ Order Lines of all rows", "It's always blank"],
          2,
          "Totals are not sums of the rows above — the measure is simply evaluated again with no category filter.",
        ),
      ]),
    ]),

    // ------------------------------------------------------------------ U2
    unit("Row context & calculated columns", "Formulas that run once per row — and how to reach related tables.", [
      lesson("Calculated columns", [
        concept(
          "One value per row, stored",
          "A **calculated column** is computed once per row when the data loads, and stored. Write it as `Table[New Column] = expression`. Inside, `Sales[Quantity]` means *this row's* quantity — that's **row context**.",
          {
            analogy: "Row context is a finger placed on one row. The formula reads values under the finger, then the finger moves down to the next row — like dragging an Excel formula down a column.",
            code: "Sales[Line Amount] = Sales[Quantity] * Sales[UnitPrice]",
          },
        ),
        code({
          prompt: "Add a calculated column **Sales[Line Amount]** = quantity × unit price.",
          starter: "Sales[Line Amount] = ",
          solution: "Sales[Line Amount] = Sales[Quantity] * Sales[UnitPrice]",
          check: col("Sales[Line Amount]"),
          hints: ["Multiply the two columns of the current row."],
        }),
        mcq(
          "When is a calculated column's value computed?",
          ["Every time a visual is drawn", "Once per row when the model refreshes, then stored", "Only for the selected rows", "When you hover over it"],
          1,
          "Columns are stored (they cost memory). Measures compute at query time. Use columns for things you slice or filter by; measures for numbers you aggregate.",
        ),
        mcq(
          "You write the measure `Bad = Sales[Quantity] * 2`. What happens?",
          ["It works", "Error: a single value for column Quantity can't be determined", "It returns 0", "It returns BLANK"],
          1,
          "A measure has no row context — there's no 'current row' to read. Aggregate it (SUM) or use an iterator.",
        ),
        code({
          prompt: "Add **Sales[Net Amount]** = quantity × unit price × (1 − discount).",
          starter: "Sales[Net Amount] = ",
          solution: "Sales[Net Amount] = Sales[Quantity] * Sales[UnitPrice] * (1 - Sales[Discount])",
          check: col("Sales[Net Amount]"),
          hints: ["Discount is a fraction like 0.05, so multiply by (1 - Sales[Discount])."],
        }),
      ]),
      lesson("RELATED: reach across relationships", [
        concept(
          "Looking things up",
          "Sales holds a ProductKey, but the product's Category lives in the Product table. **RELATED(Product[Category])** follows the relationship from the current Sales row to its one matching Product row.\n\nRELATED works from the *many* side (Sales) to the *one* side (Product, Customer, Date).",
          {
            analogy: "Each sales row carries a product ID card. RELATED walks to the Product desk, shows the card, and brings back whatever detail you asked for.",
            code: "Sales[Category] = RELATED(Product[Category])",
          },
        ),
        code({
          prompt: "Add **Sales[Category]** that brings the product's category onto each sales row.",
          starter: "Sales[Category] = ",
          solution: "Sales[Category] = RELATED(Product[Category])",
          check: col("Sales[Category]"),
          hints: ["RELATED(Product[Category])"],
        }),
        code({
          prompt: "Add **Sales[Line Cost]** = quantity × the product's UnitCost (from the Product table).",
          starter: "Sales[Line Cost] = ",
          solution: "Sales[Line Cost] = Sales[Quantity] * RELATED(Product[UnitCost])",
          check: col("Sales[Line Cost]", { mustUse: ["RELATED"] }),
          hints: ["UnitCost is only in Product, so you need RELATED."],
        }),
        mcq(
          "Can you write Product[Units Sold] = RELATED(Sales[Quantity])?",
          ["Yes", "No — one product has many sales rows; RELATED only goes many → one", "Only in a measure", "Only if the relationship is active"],
          1,
          "From the one side you'd use RELATEDTABLE(Sales) to get the many matching rows, then aggregate them.",
        ),
        code({
          prompt: "Add **Product[Units Sold]** = the total quantity sold of each product. Use SUMX over RELATEDTABLE(Sales).",
          starter: "Product[Units Sold] = ",
          solution: "Product[Units Sold] = SUMX(RELATEDTABLE(Sales), Sales[Quantity])",
          check: col("Product[Units Sold]", { mustUse: ["RELATEDTABLE"] }),
          hints: ["RELATEDTABLE(Sales) returns this product's sales rows.", "Product[Units Sold] = SUMX(RELATEDTABLE(Sales), Sales[Quantity])"],
        }),
      ]),
      lesson("Conditions in columns", [
        concept("IF and SWITCH", "`IF(condition, then, else)` picks between two results. For several bands, `SWITCH(TRUE(), cond1, r1, cond2, r2, else)` checks conditions top to bottom and returns the first match.", {
          analogy: "SWITCH(TRUE(), …) is a sorting conveyor with gates: each item drops through the first gate it fits.",
          code: 'Product[Band] =\nSWITCH(TRUE(),\n    Product[UnitPrice] >= 500, "Premium",\n    Product[UnitPrice] >= 50, "Mid",\n    "Budget")',
        }),
        code({
          prompt: 'Add **Product[Price Type]**: "Premium" when UnitPrice is at least 100, otherwise "Standard".',
          starter: "Product[Price Type] = ",
          solution: 'Product[Price Type] = IF(Product[UnitPrice] >= 100, "Premium", "Standard")',
          check: col("Product[Price Type]"),
          hints: ['IF(Product[UnitPrice] >= 100, "Premium", "Standard")'],
        }),
        code({
          prompt: 'Add **Product[Band]**: "Premium" (UnitPrice ≥ 500), "Mid" (≥ 50), else "Budget". Use SWITCH(TRUE(), …).',
          starter: "Product[Band] =\nSWITCH(TRUE(),\n    \n)",
          solution: 'Product[Band] = SWITCH(TRUE(), Product[UnitPrice] >= 500, "Premium", Product[UnitPrice] >= 50, "Mid", "Budget")',
          check: col("Product[Band]", { mustUse: ["SWITCH"] }),
          hints: ["Order matters: test the highest band first.", "The last argument is the 'else' value."],
        }),
        fill("Complete: orders of 3 or more units are 'Bulk'.", 'Sales[Order Type] = ___(Sales[Quantity] ___ 3, "Bulk", "Single")', ["IF", ">="], "IF(condition, value_if_true, value_if_false). The condition here is Sales[Quantity] >= 3. Use >= (not >) because exactly 3 units counts as Bulk.", ["IF", "SWITCH", ">=", "=", "<"]),
      ]),
    ]),

    // ------------------------------------------------------------------ U3
    unit("Iterators: the X functions", "SUMX and friends evaluate an expression row by row, then aggregate.", [
      lesson("SUMX", [
        concept(
          "Row-by-row, then total",
          "`SUMX(table, expression)` walks every row of the table, evaluates the expression in that row's context, and adds the results.\n\n`SUM(Sales[Quantity] * Sales[UnitPrice])` is **not** allowed — SUM only accepts a column. That's exactly what SUMX is for, and it needs no stored column.",
          {
            analogy: "SUMX is a supermarket cashier: scan each item (quantity × price), then ring up the total. SUM can only add a list of prices someone already wrote down.",
            code: TS,
          },
        ),
        code({
          prompt: "Create **Total Sales** = sum of quantity × unit price, using SUMX. Shown by Product[Category].",
          starter: "Total Sales = ",
          solution: TS,
          check: by(["Total Sales"], ["Product[Category]"], { mustUse: ["SUMX"] }),
          hints: ["SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])"],
        }),
        mcq("Which is valid DAX?", ["SUM(Sales[Quantity] * Sales[UnitPrice])", "SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])", "SUMX(Sales[Quantity] * Sales[UnitPrice])", "SUM(Sales, Sales[Quantity])"], 1, "SUMX takes a table first, then an expression evaluated per row."),
        code({
          prompt: "Create **Net Sales** = sum of quantity × price × (1 − discount). Shown by Sales[Channel].",
          starter: "Net Sales = ",
          solution: "Net Sales = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice] * (1 - Sales[Discount]))",
          check: by(["Net Sales"], ["Sales[Channel]"]),
          hints: ["Same as Total Sales with an extra factor."],
        }),
      ]),
      lesson("Iterators with RELATED", [
        concept("Row context reaches related tables", "Inside SUMX over Sales you have row context on Sales, so RELATED works just like in a calculated column.", { code: TC }),
        code({
          prompt: "Create **Total Cost** = sum of quantity × product UnitCost. Shown by Product[Category].",
          starter: "Total Cost = ",
          solution: TC,
          check: by(["Total Cost"], ["Product[Category]"]),
          hints: ["SUMX(Sales, Sales[Quantity] * RELATED(Product[UnitCost]))"],
        }),
        code({
          prompt: "Define **Total Sales**, **Total Cost** and **Margin** = Total Sales − Total Cost. Shown by Product[Category].",
          starter: `${TS}\n${TC}\nMargin = `,
          solution: `${TS}\n${TC}\nMargin = [Total Sales] - [Total Cost]`,
          check: by(["Margin"], ["Product[Category]"]),
          hints: ["Margin = [Total Sales] - [Total Cost]"],
        }),
        mcq("Which category has the highest margin?", ["Bikes", "Accessories", "Clothing", "Components"], 0, "Bikes sell far fewer units than accessories, but each one carries hundreds in margin (price minus cost), so they lead in total margin. Volume and value are different stories: always check which one a question asks about."),
      ]),
      lesson("MAXX, AVERAGEX, COUNTX", [
        match("Match the iterator to its job.", [
          ["MAXX", "Largest per-row result"],
          ["AVERAGEX", "Average of per-row results"],
          ["COUNTX", "Count of non-blank per-row results"],
          ["CONCATENATEX", "Join per-row text together"],
        ]),
        code({
          prompt: "Create **Biggest Line** = the largest quantity × price of any single sales row. Shown by Product[Category].",
          starter: "Biggest Line = ",
          solution: "Biggest Line = MAXX(Sales, Sales[Quantity] * Sales[UnitPrice])",
          check: by(["Biggest Line"], ["Product[Category]"]),
          hints: ["MAXX(table, expression)"],
        }),
        code({
          prompt: "Create **Avg Line Value** = the average of quantity × price per sales row. Shown by Sales[Channel].",
          starter: "Avg Line Value = ",
          solution: "Avg Line Value = AVERAGEX(Sales, Sales[Quantity] * Sales[UnitPrice])",
          check: by(["Avg Line Value"], ["Sales[Channel]"]),
          hints: ["AVERAGEX works like SUMX."],
        }),
        code({
          prompt: 'Create **Product List** = product names joined with ", " in alphabetical order. Shown by Product[Category].',
          starter: "Product List = CONCATENATEX(",
          solution: 'Product List = CONCATENATEX(VALUES(Product[Product]), Product[Product], ", ", Product[Product], ASC)',
          check: by(["Product List"], ["Product[Category]"]),
          hints: ["CONCATENATEX(table, expression, delimiter, orderBy, ASC)", "Iterate VALUES(Product[Product])."],
        }),
      ]),
    ]),

    // ------------------------------------------------------------------ U4
    unit("Filter context & CALCULATE", "The single most important idea in DAX.", [
      lesson("Filter context", [
        concept(
          "Every cell has filters",
          "The rows, columns, slicers and filters of a visual combine into a **filter context**. In the cell for Category = Bikes and Year = 2024, only Sales rows matching both are visible. The measure then aggregates whatever is visible.\n\nFilters travel along relationships from the *one* side to the *many* side: filtering Product[Category] filters Sales.",
          {
            analogy: "Filter context is a stack of coloured glass over your data. Each slicer or row header adds a pane; the measure only sees light that gets through all of them.",
          },
        ),
        mcq(
          "A visual has Product[Color] on rows and a slicer Year = 2024. In the 'Red' cell, which Sales rows does Total Sales see?",
          ["All rows", "Red products only", "2024 rows only", "Rows that are Red AND in 2024"],
          3,
          "Every active filter (the row, the slicer, any page or visual filter) applies at once, and they combine with AND. The cell only sees Sales rows that are Red and in 2024, like a shop assistant handed several conditions on one slip.",
        ),
        mcq(
          "Does a filter on Sales[Channel] = \"Online\" filter the Product table?",
          ["Yes, always", "No — filters flow from one side to many side, not back", "Only for RELATED", "Only in totals"],
          1,
          "With a single-direction relationship, Sales does not filter Product. That's why COUNTROWS(Product) still shows 13 in every channel row.",
        ),
      ]),
      lesson("CALCULATE adds or replaces filters", [
        concept(
          "CALCULATE(expression, filters…)",
          "**CALCULATE** evaluates an expression in a *modified* filter context. `CALCULATE([Total Sales], Sales[Channel] = \"Online\")` shows online sales in every cell — even in the 'Store' row, because the new filter **replaces** any existing filter on Sales[Channel].",
          {
            analogy: "CALCULATE is a director shouting 'take two — but this time…'. Same scene (the cell), with some props swapped out.",
            code: `${TS}\nOnline Sales = CALCULATE([Total Sales], Sales[Channel] = "Online")`,
          },
        ),
        code({
          prompt: "Create **Online Sales** = Total Sales for the Online channel only. Shown by Product[Category].",
          starter: `${TS}\nOnline Sales = `,
          solution: `${TS}\nOnline Sales = CALCULATE([Total Sales], Sales[Channel] = "Online")`,
          check: by(["Online Sales"], ["Product[Category]"], { mustUse: ["CALCULATE"] }),
          hints: ['CALCULATE([Total Sales], Sales[Channel] = "Online")'],
        }),
        code({
          prompt: "Create **Bike Sales** = Total Sales where Product[Category] is \"Bikes\". Shown by Customer[Country].",
          starter: `${TS}\nBike Sales = `,
          solution: `${TS}\nBike Sales = CALCULATE([Total Sales], Product[Category] = "Bikes")`,
          check: by(["Bike Sales"], ["Customer[Country]"]),
          hints: ["Filter the Product table's Category column."],
        }),
        mcq(
          "Online Sales is placed in a table with Sales[Channel] on rows. What does the 'Store' row show?",
          ["BLANK", "Store sales", "Online sales — the CALCULATE filter replaced the Store filter", "Total of both channels"],
          2,
          "A boolean filter in CALCULATE overwrites existing filters on the same column.",
        ),
        code({
          prompt: "Create **Black or Red Sales** = Total Sales for products whose Color is Black or Red (use IN). Shown by Product[Category].",
          starter: `${TS}\nBlack or Red Sales = `,
          solution: `${TS}\nBlack or Red Sales = CALCULATE([Total Sales], Product[Color] IN {"Black", "Red"})`,
          check: by(["Black or Red Sales"], ["Product[Category]"]),
          hints: ['Product[Color] IN {"Black", "Red"}'],
        }),
        code({
          prompt: "Create **Big Online Lines** = number of Sales rows that are Online AND have Quantity ≥ 3. Pass two filter arguments. Shown by Product[Category].",
          starter: "Big Online Lines = ",
          solution: 'Big Online Lines = CALCULATE(COUNTROWS(Sales), Sales[Channel] = "Online", Sales[Quantity] >= 3)',
          check: by(["Big Online Lines"], ["Product[Category]"]),
          hints: ["Separate filter arguments are combined with AND."],
        }),
      ]),
      lesson("KEEPFILTERS", [
        concept("Intersect instead of replace", "Wrap a filter in **KEEPFILTERS** to *intersect* it with the existing filter instead of replacing it. Now the 'Store' row shows BLANK, because Store ∩ Online is empty.", {
          analogy: "Normal CALCULATE swaps the lens. KEEPFILTERS stacks an extra lens on top of the one already there.",
          code: `${TS}\nOnline KF = CALCULATE([Total Sales], KEEPFILTERS(Sales[Channel] = "Online"))`,
        }),
        code({
          prompt: "Create **Online KF** = Online sales using KEEPFILTERS. Shown by Sales[Channel] — the Store row should disappear.",
          starter: `${TS}\nOnline KF = `,
          solution: `${TS}\nOnline KF = CALCULATE([Total Sales], KEEPFILTERS(Sales[Channel] = "Online"))`,
          check: by(["Online KF"], ["Sales[Channel]"], { mustUse: ["KEEPFILTERS"] }),
          hints: ["Wrap the condition: KEEPFILTERS(Sales[Channel] = \"Online\")"],
        }),
        mcq(
          "With Product[Color] on rows, which measure shows a value only on the Red row?",
          ['CALCULATE([Total Sales], Product[Color] = "Red")', 'CALCULATE([Total Sales], KEEPFILTERS(Product[Color] = "Red"))', "Both", "Neither"],
          1,
          "A plain CALCULATE filter on Product[Color] replaces the row's colour filter, so every row shows red sales. KEEPFILTERS intersects with the row instead: only the Red row survives, and the other rows go blank.",
        ),
      ]),
    ]),

    // ------------------------------------------------------------------ U5
    unit("Removing filters: the ALL family", "Percent of total, of category, and of selection.", [
      lesson("ALL and % of total", [
        concept(
          "ALL removes filters",
          "Inside CALCULATE, `ALL(Product)` removes every filter on the Product table. So `CALCULATE([Total Sales], ALL(Product))` is the grand total, whatever product row you're on. Divide by it to get a share.",
          {
            analogy: "ALL is stepping back from the window to see the whole street — the numerator is your house, the denominator is the street.",
            code: `${TS}\n% of Total = DIVIDE([Total Sales], CALCULATE([Total Sales], ALL(Product)))`,
          },
        ),
        code({
          prompt: "Create **% of Total** = each category's share of all sales. Shown by Product[Category].",
          starter: `${TS}\n% of Total = `,
          solution: `${TS}\n% of Total = DIVIDE([Total Sales], CALCULATE([Total Sales], ALL(Product)))`,
          check: by(["% of Total"], ["Product[Category]"], { mustUse: ["ALL"] }),
          hints: ["Denominator: CALCULATE([Total Sales], ALL(Product))"],
        }),
        mcq("What does % of Total show on the Total row?", ["0%", "100%", "BLANK", "25%"], 1, "On the Total row there's no colour (or category) filter, so the numerator is the grand total, and so is the denominator (which uses ALL). Grand total \u00f7 grand total = 100%, a quick sanity check for any % of total measure."),
        code({
          prompt: "Create **% of Channel Total** = share of all sales across channels. Shown by Sales[Channel]. Remove filters only from Sales[Channel].",
          starter: `${TS}\n% of Channel Total = `,
          solution: `${TS}\n% of Channel Total = DIVIDE([Total Sales], CALCULATE([Total Sales], ALL(Sales[Channel])))`,
          check: by(["% of Channel Total"], ["Sales[Channel]"]),
          hints: ["ALL can take a single column: ALL(Sales[Channel])."],
        }),
      ]),
      lesson("Share within a group", [
        concept("Remove one level, keep another", "With Category and Product on rows, `ALL(Product[Product])` removes only the product filter — the category filter stays. That gives each product's share **of its category**. `REMOVEFILTERS` is a clearer synonym for ALL inside CALCULATE.", {
          code: `${TS}\n% of Category = DIVIDE([Total Sales], CALCULATE([Total Sales], REMOVEFILTERS(Product[Product])))`,
        }),
        code({
          prompt: "Create **% of Category** = each product's share of its category's sales. Shown by Category and Product.",
          starter: `${TS}\n% of Category = `,
          solution: `${TS}\n% of Category = DIVIDE([Total Sales], CALCULATE([Total Sales], REMOVEFILTERS(Product[Product])))`,
          check: by(["% of Category"], ["Product[Category]", "Product[Product]"]),
          hints: ["Remove only the Product[Product] filter."],
        }),
        concept("ALLEXCEPT", "`ALLEXCEPT(Product, Product[Category])` removes filters from every Product column **except** Category. Careful: it only *keeps* a Category filter that's actually there — it doesn't add one.", {
          code: `${TS}\nCategory Sales = CALCULATE([Total Sales], ALLEXCEPT(Product, Product[Category]))`,
        }),
        code({
          prompt: "Create **Category Sales** = the sales of the product's whole category, using ALLEXCEPT. Shown by Category and Product.",
          starter: `${TS}\nCategory Sales = `,
          solution: `${TS}\nCategory Sales = CALCULATE([Total Sales], ALLEXCEPT(Product, Product[Category]))`,
          check: by(["Category Sales"], ["Product[Category]", "Product[Product]"], { mustUse: ["ALLEXCEPT"] }),
          hints: ["ALLEXCEPT(Product, Product[Category])"],
        }),
      ]),
      lesson("ALLSELECTED", [
        concept("Respect the slicer", "`ALLSELECTED` removes the filters coming from the visual's own rows but keeps filters from slicers. Use it for 'share of what I've selected'.", {
          analogy: "ALL zooms out to the whole world. ALLSELECTED zooms out only to the edge of the map you've already cropped.",
          code: `${TS}\n% of Selected = DIVIDE([Total Sales], CALCULATE([Total Sales], ALLSELECTED(Product)))`,
        }),
        code({
          prompt: "A slicer selects Bikes and Clothing. Create **% of Selected** = each category's share of the *selected* sales. Shown by Category.",
          starter: `${TS}\n% of Selected = `,
          solution: `${TS}\n% of Selected = DIVIDE([Total Sales], CALCULATE([Total Sales], ALLSELECTED(Product)))`,
          check: by(["% of Selected"], ["Product[Category]"], { slicers: [{ column: "Product[Category]", values: ["Bikes", "Clothing"] }], mustUse: ["ALLSELECTED"] }),
          hints: ["Swap ALL for ALLSELECTED."],
        }),
        mcq(
          "With that slicer, what would % of Total (using ALL) show for Bikes and Clothing combined?",
          ["100%", "Less than 100% — ALL also removes the slicer", "More than 100%", "BLANK"],
          1,
          "ALL ignores the slicer, so the denominator includes Accessories and Components too.",
        ),
      ]),
    ]),

    // ------------------------------------------------------------------ U6
    unit("FILTER & table functions", "Build virtual tables and filter them row by row.", [
      lesson("FILTER", [
        concept(
          "FILTER returns a table",
          "`FILTER(table, condition)` keeps the rows where the condition is TRUE. Use it as a CALCULATE filter when the condition needs an expression (like quantity × price) or a measure, which a simple column filter can't do.",
          {
            analogy: "FILTER is a sieve: pour the table in, shake, keep what stays on top.",
            code: `${TS}\nLarge Line Sales = CALCULATE([Total Sales], FILTER(Sales, Sales[Quantity] * Sales[UnitPrice] >= 1000))`,
          },
        ),
        code({
          prompt: "Create **Large Line Sales** = Total Sales from sales rows worth at least 1000 (quantity × price). Shown by Product[Category].",
          starter: `${TS}\nLarge Line Sales = `,
          solution: `${TS}\nLarge Line Sales = CALCULATE([Total Sales], FILTER(Sales, Sales[Quantity] * Sales[UnitPrice] >= 1000))`,
          check: by(["Large Line Sales"], ["Product[Category]"], { mustUse: ["FILTER"] }),
          hints: ["FILTER(Sales, Sales[Quantity] * Sales[UnitPrice] >= 1000)"],
        }),
        code({
          prompt: "Create **Discounted Lines** = number of sales rows with a Discount above 0. Use COUNTROWS(FILTER(…)). Shown by Sales[Channel].",
          starter: "Discounted Lines = ",
          solution: "Discounted Lines = COUNTROWS(FILTER(Sales, Sales[Discount] > 0))",
          check: by(["Discounted Lines"], ["Sales[Channel]"]),
          hints: ["COUNTROWS counts the rows FILTER keeps."],
        }),
        mcq(
          "Which is usually better for performance?",
          ['CALCULATE([Total Sales], Product[Color] = "Red")', 'CALCULATE([Total Sales], FILTER(Product, Product[Color] = "Red"))', "They're always identical", "Neither works"],
          0,
          "A column filter only touches one column. FILTER over a whole table iterates every row and filters all its columns — keep FILTER for conditions that need it.",
        ),
      ]),
      lesson("VALUES and counting what's visible", [
        concept("VALUES(column)", "`VALUES(Product[Product])` returns the distinct product names visible in the current filter context. Iterate it or filter it to count or rank things.", {
          code: `${TS}\nStar Products = COUNTROWS(FILTER(VALUES(Product[Product]), [Total Sales] > 5000))`,
        }),
        code({
          prompt: "Create **Star Products** = number of products with Total Sales above 5000. Shown by Product[Category].",
          starter: `${TS}\nStar Products = `,
          solution: `${TS}\nStar Products = COUNTROWS(FILTER(VALUES(Product[Product]), [Total Sales] > 5000))`,
          check: by(["Star Products"], ["Product[Category]"]),
          hints: ["Filter VALUES(Product[Product]) by the measure."],
        }),
        code({
          prompt: "Create **Colors Sold** = number of distinct product colors that have sales. Shown by Product[Category].",
          starter: `${TS}\nColors Sold = `,
          solution: `${TS}\nColors Sold = COUNTROWS(FILTER(VALUES(Product[Color]), [Total Sales] > 0))`,
          check: by(["Colors Sold"], ["Product[Category]"]),
          hints: ["Same pattern as Star Products, with Product[Color]."],
        }),
      ]),
      lesson("TOPN and ADDCOLUMNS", [
        concept("Top N inside a measure", "`TOPN(3, VALUES(Product[Product]), [Total Sales])` returns the three best-selling products. Feed it to SUMX to add up their sales.", {
          code: `${TS}\nTop 3 Sales = SUMX(TOPN(3, VALUES(Product[Product]), [Total Sales]), [Total Sales])`,
        }),
        code({
          prompt: "Create **Top 3 Sales** = combined sales of the 3 best-selling products. Shown by Customer[Country].",
          starter: `${TS}\nTop 3 Sales = `,
          solution: `${TS}\nTop 3 Sales = SUMX(TOPN(3, VALUES(Product[Product]), [Total Sales]), [Total Sales])`,
          check: by(["Top 3 Sales"], ["Customer[Country]"], { mustUse: ["TOPN"] }),
          hints: ["SUMX over TOPN(...)"],
        }),
        arrange("Arrange a query that lists categories with their sales.", ["EVALUATE", "ADDCOLUMNS(", "VALUES(Product[Category])", ",", '"Sales"', ",", "[Total Sales]", ")"], ["FILTER(", "SUM("], "ADDCOLUMNS(table, \"Name\", expression) adds computed columns to a table."),
      ]),
    ]),

    // ------------------------------------------------------------------ U7
    unit("Variables & logic", "Readable, faster measures with VAR, SWITCH and BLANK handling.", [
      lesson("VAR … RETURN", [
        concept(
          "Name your intermediate results",
          "`VAR` stores a value once; `RETURN` gives the final result. Variables are evaluated where they're defined, make measures easier to read and avoid computing the same thing twice.",
          {
            analogy: "Variables are sticky notes on your desk: work out the sales once, write it down, and reuse the note instead of recounting.",
            code: `${TS}\n${TC}\nMargin % =\nVAR Sales = [Total Sales]\nVAR Cost = [Total Cost]\nRETURN DIVIDE(Sales - Cost, Sales)`,
          },
        ),
        code({
          prompt: "Create **Margin %** = (sales − cost) ÷ sales, using two variables. Shown by Product[Category].",
          starter: `${TS}\n${TC}\nMargin % =\nVAR S = [Total Sales]\nVAR C = [Total Cost]\nRETURN `,
          solution: `${TS}\n${TC}\nMargin % =\nVAR S = [Total Sales]\nVAR C = [Total Cost]\nRETURN DIVIDE(S - C, S)`,
          check: by(["Margin %"], ["Product[Category]"], { mustUse: ["VAR"] }),
          hints: ["RETURN DIVIDE(S - C, S)"],
        }),
        mcq(
          "Inside CALCULATE(V, Product[Color] = \"Red\") where V is a variable defined earlier, what do you get?",
          ["Red-only value", "The original value of V — variables are already computed and ignore later filters", "An error", "BLANK"],
          1,
          "A classic trap: variables are constants once defined. Put the CALCULATE inside the VAR instead.",
        ),
      ]),
      lesson("SWITCH, SELECTEDVALUE, HASONEVALUE", [
        concept("Reading the selection", "`SELECTEDVALUE(Product[Category], \"All\")` returns the single category in context, or the fallback when there's zero or many. `HASONEVALUE` tells you whether exactly one value is visible — handy for blanking totals.", {
          code: 'Category Label = SELECTEDVALUE(Product[Category], "All categories")',
        }),
        code({
          prompt: 'Create **Category Label** = the current category, or "All categories" when there isn\'t exactly one. Shown by Product[Category].',
          starter: "Category Label = ",
          solution: 'Category Label = SELECTEDVALUE(Product[Category], "All categories")',
          check: by(["Category Label"], ["Product[Category]"]),
          hints: ["SELECTEDVALUE(column, alternate)"],
        }),
        code({
          prompt: 'Create **Sales Tier**: "High" when Total Sales ≥ 20000, "Medium" when ≥ 5000, else "Low". Shown by Product[Product].',
          starter: `${TS}\nSales Tier =\nVAR S = [Total Sales]\nRETURN SWITCH(TRUE(),\n    \n)`,
          solution: `${TS}\nSales Tier =\nVAR S = [Total Sales]\nRETURN SWITCH(TRUE(), ISBLANK(S), BLANK(), S >= 20000, "High", S >= 5000, "Medium", "Low")`,
          check: by(["Sales Tier"], ["Product[Product]"], { mustUse: ["SWITCH"] }),
          hints: ["Return BLANK() when there are no sales, so unsold products stay hidden.", "SWITCH(TRUE(), ISBLANK(S), BLANK(), S >= 20000, \"High\", ...)"],
        }),
      ]),
      lesson("Working with BLANK", [
        concept("BLANK is not zero", "BLANK means 'no value'. BLANK + 5 = 5, but BLANK × 5 = BLANK. Visuals hide rows where every measure is BLANK. Use `COALESCE([Total Sales], 0)` to show zeros — but think twice: it makes every product (even unsold ones) appear.", {
          code: `${TS}\nSales or Zero = COALESCE([Total Sales], 0)`,
        }),
        mcq("What is BLANK() + 10 in DAX?", ["BLANK", "10", "Error", "0"], 1, "In addition and subtraction DAX treats BLANK as 0, so BLANK() + 10 = 10. Multiplication and division keep BLANK (BLANK() * 10 is BLANK), which is why a blank sales row stays empty instead of showing 0."),
        code({
          prompt: "Create **Sales or Zero** = Total Sales, but 0 instead of BLANK. Shown by Product[Product] — Kickstand now appears with 0.",
          starter: `${TS}\nSales or Zero = `,
          solution: `${TS}\nSales or Zero = COALESCE([Total Sales], 0)`,
          check: by(["Sales or Zero"], ["Product[Product]"]),
          hints: ["COALESCE returns the first non-blank argument."],
        }),
      ]),
    ]),

    // ------------------------------------------------------------------ U8
    unit("Time intelligence", "Year-to-date, prior year, growth and rolling averages.", [
      lesson("The date table & YTD", [
        concept(
          "Why a Date table?",
          "Time-intelligence functions need a continuous **Date table** related to your facts (here 'Date'[Date] → Sales[OrderDate]). `TOTALYTD([Total Sales], 'Date'[Date])` sums from 1 January up to the last date in the current context.",
          {
            analogy: "YTD is a car's trip odometer that someone resets every New Year's Day.",
            code: `${TS}\nSales YTD = TOTALYTD([Total Sales], 'Date'[Date])`,
          },
        ),
        code({
          prompt: "Create **Sales YTD**. Shown by Year and Quarter.",
          starter: `${TS}\nSales YTD = `,
          solution: `${TS}\nSales YTD = TOTALYTD([Total Sales], 'Date'[Date])`,
          check: by(["Sales YTD"], ["Date[Year]", "Date[Quarter]"]),
          hints: ["TOTALYTD(expression, 'Date'[Date])"],
        }),
        code({
          prompt: "Write the same YTD using CALCULATE and DATESYTD. Name it **Sales YTD 2**. Shown by Year and Month.",
          starter: `${TS}\nSales YTD 2 = `,
          solution: `${TS}\nSales YTD 2 = CALCULATE([Total Sales], DATESYTD('Date'[Date]))`,
          check: by(["Sales YTD 2"], ["Date[Year]", "Date[Month]"], { mustUse: ["DATESYTD"] }),
          hints: ["DATESYTD returns the dates from Jan 1 to the last visible date."],
        }),
        mcq("'Date' is quoted in 'Date'[Date] because…", ["Date is a reserved word / function name", "It contains spaces", "Quotes make it faster", "It's a calculated table"], 0, "Quote table names that clash with keywords or contain spaces."),
      ]),
      lesson("Prior year & growth", [
        concept("SAMEPERIODLASTYEAR", "`CALCULATE([Total Sales], SAMEPERIODLASTYEAR('Date'[Date]))` shifts the visible dates back one year. Growth % is then (this − last) ÷ last.", {
          code: `${TS}\nSales PY = CALCULATE([Total Sales], SAMEPERIODLASTYEAR('Date'[Date]))\nYoY % = DIVIDE([Total Sales] - [Sales PY], [Sales PY])`,
        }),
        code({
          prompt: "Create **Sales PY** (same period last year). Shown by Year and Quarter.",
          starter: `${TS}\nSales PY = `,
          solution: `${TS}\nSales PY = CALCULATE([Total Sales], SAMEPERIODLASTYEAR('Date'[Date]))`,
          check: by(["Sales PY"], ["Date[Year]", "Date[Quarter]"]),
          hints: ["CALCULATE + SAMEPERIODLASTYEAR('Date'[Date])"],
        }),
        code({
          prompt: "Create **Sales PY** and **YoY %** = growth vs last year. Shown by Date[Year] and Date[Quarter], 2024 only (slicer).",
          starter: `${TS}\nSales PY = CALCULATE([Total Sales], SAMEPERIODLASTYEAR('Date'[Date]))\nYoY % = `,
          solution: `${TS}\nSales PY = CALCULATE([Total Sales], SAMEPERIODLASTYEAR('Date'[Date]))\nYoY % = DIVIDE([Total Sales] - [Sales PY], [Sales PY])`,
          check: by(["YoY %"], ["Date[Year]", "Date[Quarter]"], { slicers: [{ column: "Date[Year]", values: [2024] }] }),
          hints: ["DIVIDE(current − previous, previous)"],
        }),
        code({
          prompt: "Create **Sales PM** = sales in the previous month, using DATEADD. Shown by Date[YearMonth], 2024 only.",
          starter: `${TS}\nSales PM = `,
          solution: `${TS}\nSales PM = CALCULATE([Total Sales], DATEADD('Date'[Date], -1, MONTH))`,
          check: by(["Sales PM"], ["Date[YearMonth]"], { slicers: [{ column: "Date[Year]", values: [2024] }] }),
          hints: ["DATEADD('Date'[Date], -1, MONTH)"],
        }),
      ]),
      lesson("Rolling windows", [
        concept("DATESINPERIOD", "`DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -3, MONTH)` returns the 3 months ending at the last visible date — perfect for rolling totals and moving averages.", {
          analogy: "A rolling window is a train window: as the train moves forward, the same width of landscape slides past.",
          code: `${TS}\nSales R3M = CALCULATE([Total Sales], DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -3, MONTH))`,
        }),
        code({
          prompt: "Create **Sales R3M** = rolling 3-month sales. Shown by Date[YearMonth], 2024 only.",
          starter: `${TS}\nSales R3M = `,
          solution: `${TS}\nSales R3M = CALCULATE([Total Sales], DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -3, MONTH))`,
          check: by(["Sales R3M"], ["Date[YearMonth]"], { slicers: [{ column: "Date[Year]", values: [2024] }], mustUse: ["DATESINPERIOD"] }),
          hints: ["Anchor at MAX('Date'[Date]) and go back -3 MONTH."],
        }),
        code({
          prompt: "Create **Avg Monthly R3M** = rolling 3-month sales ÷ 3. Shown by Date[YearMonth], 2024 only.",
          starter: `${TS}\nAvg Monthly R3M =\nVAR R3 = CALCULATE([Total Sales], DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -3, MONTH))\nRETURN `,
          solution: `${TS}\nAvg Monthly R3M =\nVAR R3 = CALCULATE([Total Sales], DATESINPERIOD('Date'[Date], MAX('Date'[Date]), -3, MONTH))\nRETURN DIVIDE(R3, 3)`,
          check: by(["Avg Monthly R3M"], ["Date[YearMonth]"], { slicers: [{ column: "Date[Year]", values: [2024] }] }),
          hints: ["RETURN DIVIDE(R3, 3)"],
        }),
        code({
          prompt: "Create **Sales MTD** using TOTALMTD. Shown by Date[YearMonth], 2024 only.",
          starter: `${TS}\nSales MTD = `,
          solution: `${TS}\nSales MTD = TOTALMTD([Total Sales], 'Date'[Date])`,
          check: by(["Sales MTD"], ["Date[YearMonth]"], { slicers: [{ column: "Date[Year]", values: [2024] }] }),
          hints: ["Same shape as TOTALYTD."],
        }),
      ]),
    ]),

    // ------------------------------------------------------------------ U9
    unit("Context transition & advanced patterns", "What really happens when a measure meets a row — plus ranking and relationships.", [
      lesson("Context transition", [
        concept(
          "From row to filter",
          "When a **measure** (or CALCULATE) is evaluated inside a row context, DAX turns the current row into an equivalent filter. That's **context transition**. So `AVERAGEX(VALUES(Product[Product]), [Total Sales])` computes Total Sales *for each product*, then averages them.\n\nA bare `SUM(...)` inside an iterator does **not** transition — it ignores the row and returns the same total every time.",
          {
            analogy: "Row context is a finger on a row; context transition takes that finger and turns it into a filter pane: 'show me only what matches this row'.",
            code: `${TS}\nAvg per Product = AVERAGEX(VALUES(Product[Product]), [Total Sales])`,
          },
        ),
        mcq(
          "In SUMX(Product, SUM(Sales[Quantity])), with no filters, what is each per-row result?",
          ["That product's quantity", "The grand total quantity — SUM doesn't see the row", "BLANK", "An error"],
          1,
          "No CALCULATE, no context transition. Wrap it: SUMX(Product, CALCULATE(SUM(Sales[Quantity]))).",
        ),
        code({
          prompt: "Create **Avg per Product** = average Total Sales per product (products without sales are skipped). Shown by Product[Category].",
          starter: `${TS}\nAvg per Product = `,
          solution: `${TS}\nAvg per Product = AVERAGEX(VALUES(Product[Product]), [Total Sales])`,
          check: by(["Avg per Product"], ["Product[Category]"]),
          hints: ["Iterate VALUES(Product[Product]) and reference the measure."],
        }),
        code({
          prompt: "Create **Best Customer Sales** = the highest Total Sales of any single customer. Shown by Customer[Country].",
          starter: `${TS}\nBest Customer Sales = `,
          solution: `${TS}\nBest Customer Sales = MAXX(VALUES(Customer[Customer]), [Total Sales])`,
          check: by(["Best Customer Sales"], ["Customer[Country]"]),
          hints: ["MAXX over VALUES(Customer[Customer])."],
        }),
      ]),
      lesson("Ranking with RANKX", [
        concept("RANKX(table, expression)", "`RANKX(ALL(Product[Product]), [Total Sales])` ranks the current product against **all** products. ALL is essential: without it, the table would only contain the current product and every rank would be 1. Blank the total with HASONEVALUE.", {
          code: `${TS}\nProduct Rank = IF(HASONEVALUE(Product[Product]), RANKX(ALL(Product[Product]), [Total Sales]))`,
        }),
        code({
          prompt: "Create **Product Rank** (1 = best seller), blank on the total row. Shown by Product[Product].",
          starter: `${TS}\nProduct Rank = `,
          solution: `${TS}\nProduct Rank = IF(HASONEVALUE(Product[Product]), RANKX(ALL(Product[Product]), [Total Sales]))`,
          check: by(["Product Rank"], ["Product[Product]"], { mustUse: ["RANKX"] }),
          hints: ["IF(HASONEVALUE(Product[Product]), RANKX(ALL(Product[Product]), [Total Sales]))"],
        }),
        mcq("Why does RANKX(VALUES(Product[Product]), [Total Sales]) give 1 on every row?", ["VALUES only sees the current product, so it's ranked against itself", "RANKX is broken", "Because of BLANK", "It sorts ascending"], 0, "Inside each row of the visual, VALUES(Product[Product]) contains just that one product, so it's ranked against a list of one and always comes 1st. Rank against ALL(Product[Product]) (every product) or ALLSELECTED (those the slicers allow)."),
        code({
          prompt: "Create **Customer Rank** among all customers, blank on total. Shown by Customer[Customer].",
          starter: `${TS}\nCustomer Rank = `,
          solution: `${TS}\nCustomer Rank = IF(HASONEVALUE(Customer[Customer]), RANKX(ALL(Customer[Customer]), [Total Sales]))`,
          check: by(["Customer Rank"], ["Customer[Customer]"]),
          hints: ["Same pattern with Customer[Customer]."],
        }),
      ]),
      lesson("USERELATIONSHIP & TREATAS", [
        concept("Inactive relationships", "Sales has two dates. OrderDate → Date is active; ShipDate → Date is inactive (dotted line). `USERELATIONSHIP(Sales[ShipDate], 'Date'[Date])` activates it inside one CALCULATE.", {
          analogy: "Two roads lead from Sales to the calendar; only one has its gate open. USERELATIONSHIP opens the other gate for one trip.",
          code: `${TS}\nShipped Sales = CALCULATE([Total Sales], USERELATIONSHIP(Sales[ShipDate], 'Date'[Date]))`,
        }),
        code({
          prompt: "Create **Shipped Sales** = sales by ship date. Shown by Date[Year] and Date[Quarter].",
          starter: `${TS}\nShipped Sales = `,
          solution: `${TS}\nShipped Sales = CALCULATE([Total Sales], USERELATIONSHIP(Sales[ShipDate], 'Date'[Date]))`,
          check: by(["Shipped Sales"], ["Date[Year]", "Date[Quarter]"], { mustUse: ["USERELATIONSHIP"] }),
          hints: ["USERELATIONSHIP(Sales[ShipDate], 'Date'[Date]) as a CALCULATE argument."],
        }),
        concept("TREATAS: a virtual relationship", "The Targets table isn't related to Product. `TREATAS(VALUES(Product[Category]), Targets[Category])` takes the categories visible in Product and applies them as a filter on Targets.", {
          code: "Target = SUMX(Targets, Targets[Q1] + Targets[Q2] + Targets[Q3] + Targets[Q4])\nTarget by Category = CALCULATE([Target], TREATAS(VALUES(Product[Category]), Targets[Category]))",
        }),
        code({
          prompt: "Create **Target** (sum of Q1..Q4 across Targets rows) and **Target by Category** that respects Product[Category] via TREATAS. Shown by Product[Category].",
          starter: "Target = SUMX(Targets, Targets[Q1] + Targets[Q2] + Targets[Q3] + Targets[Q4])\nTarget by Category = ",
          solution: "Target = SUMX(Targets, Targets[Q1] + Targets[Q2] + Targets[Q3] + Targets[Q4])\nTarget by Category = CALCULATE([Target], TREATAS(VALUES(Product[Category]), Targets[Category]))",
          check: by(["Target by Category"], ["Product[Category]"], { mustUse: ["TREATAS"] }),
          hints: ["TREATAS(VALUES(Product[Category]), Targets[Category])"],
        }),
      ]),
    ]),

    // ------------------------------------------------------------------ U10
    unit("DAX queries", "EVALUATE tables in the DAX query view to test and debug.", [
      lesson("EVALUATE basics", [
        concept(
          "Queries return tables",
          "In Power BI's **DAX query view**, `EVALUATE <table expression>` shows a table. It's the best way to see what FILTER, VALUES or SUMMARIZECOLUMNS actually return. Add `ORDER BY` to sort.",
          {
            analogy: "Measures are the dishes you serve; DAX queries are tasting spoons — you dip in to check what's really in the pot.",
            code: 'EVALUATE\nFILTER(Product, Product[Category] = "Bikes")\nORDER BY Product[UnitPrice] DESC',
          },
        ),
        code({
          prompt: "Return all **Product** rows with Category = \"Accessories\", sorted by UnitPrice descending.",
          starter: "EVALUATE\n",
          solution: 'EVALUATE\nFILTER(Product, Product[Category] = "Accessories")\nORDER BY Product[UnitPrice] DESC',
          check: query(),
          hints: ["EVALUATE FILTER(...) ORDER BY Product[UnitPrice] DESC"],
        }),
        code({
          prompt: "Return the distinct values of Customer[Country].",
          starter: "EVALUATE\n",
          solution: "EVALUATE\nVALUES(Customer[Country])",
          check: query(),
          hints: ["VALUES(column)"],
        }),
      ]),
      lesson("SUMMARIZECOLUMNS", [
        concept("Group and aggregate", "`SUMMARIZECOLUMNS(groupColumns…, \"Name\", expression)` is what Power BI visuals generate under the hood. Define measures for the query with `DEFINE MEASURE Table[Name] = …`.", {
          code: `DEFINE\n    MEASURE Sales[Total Sales] = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])\nEVALUATE\nSUMMARIZECOLUMNS(Customer[Country], "Sales", [Total Sales])\nORDER BY [Sales] DESC`,
        }),
        code({
          prompt: "Return each Customer[Country] with its total sales in a column named \"Sales\", highest first.",
          starter: "DEFINE\n    MEASURE Sales[Total Sales] = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])\nEVALUATE\n",
          solution: 'DEFINE\n    MEASURE Sales[Total Sales] = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])\nEVALUATE\nSUMMARIZECOLUMNS(Customer[Country], "Sales", [Total Sales])\nORDER BY [Sales] DESC',
          check: query(),
          hints: ['SUMMARIZECOLUMNS(Customer[Country], "Sales", [Total Sales])'],
        }),
        code({
          prompt: "Return Year × Channel with total quantity in a column named \"Qty\", sorted by Year then Channel.",
          starter: "EVALUATE\n",
          solution: 'EVALUATE\nSUMMARIZECOLUMNS(\'Date\'[Year], Sales[Channel], "Qty", SUM(Sales[Quantity]))\nORDER BY \'Date\'[Year], Sales[Channel]',
          check: query(),
          hints: ["Group by two columns from different tables."],
        }),
      ]),
      lesson("Top N queries", [
        code({
          prompt: 'Return the top 5 products by sales: columns Product[Product] and "Sales", highest first.',
          starter: "DEFINE\n    MEASURE Sales[Total Sales] = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])\nEVALUATE\n",
          solution: 'DEFINE\n    MEASURE Sales[Total Sales] = SUMX(Sales, Sales[Quantity] * Sales[UnitPrice])\nEVALUATE\nTOPN(5, ADDCOLUMNS(VALUES(Product[Product]), "Sales", [Total Sales]), [Sales], DESC)\nORDER BY [Sales] DESC',
          check: query({ mustUse: ["TOPN"] }),
          hints: ["TOPN(5, ADDCOLUMNS(VALUES(Product[Product]), \"Sales\", [Total Sales]), [Sales], DESC)"],
        }),
        fill("Complete the query header.", "___\n    MEASURE Sales[Qty] = SUM(Sales[Quantity])\n___\n    ROW(\"Total Qty\", [Qty])", ["DEFINE", "EVALUATE"], "A DAX query starts with DEFINE (query-scoped measures and variables you want to test), then EVALUATE returns the table. Like a recipe: list the ingredients you'll prepare, then serve the dish.", ["DEFINE", "EVALUATE", "RETURN", "VAR"]),
        mcq("Which function does a Power BI table visual generate under the hood?", ["SUMMARIZE", "SUMMARIZECOLUMNS", "GROUPBY", "ADDCOLUMNS"], 1, "Table and matrix visuals send a SUMMARIZECOLUMNS query: group-by columns, filters, then the measures. In Power BI Desktop, Performance Analyzer → Copy query shows the exact query, which you can paste into the DAX query view to debug."),
      ]),
    ]),
    ...daxBusinessUnits,
    ...daxAdvancedUnits,
    ...daxModernUnits,
    ...daxPresentUnits,
  ],
);
