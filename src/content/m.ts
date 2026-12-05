import { arrange, buildCourse, code, concept, fill, lesson, match, mcq, unit } from "./types";
import { mBusinessUnits } from "./m-business";
import { mAdvancedUnits } from "./m-advanced";

export const m = buildCourse(
  {
    lang: "m",
    name: "Power Query M",
    short: "M",
    tagline: "Shape, clean and combine data before it reaches the model.",
    where: "Transform data → Advanced Editor (every Applied Step is a line of M).",
  },
  [
    // ------------------------------------------------------------------ U1
    unit("Power Query basics", "Read and write the let … in recipe behind every query.", [
      lesson("Queries are recipes", [
        concept(
          "let … in",
          "Every Power Query is one **let … in** expression. Each line after `let` is a named step (`Name = expression,`); the expression after `in` is what the query returns. The Applied Steps pane is just these names.\n\nSteps refer to earlier steps by name. Names with spaces are written `#\"Filtered Rows\"`.",
          {
            analogy: "A query is a recipe card. Each step is one instruction ('chop', 'fry'); the `in` line says which bowl to serve.",
            code: 'let\n    Source = Sales,\n    #"Kept Online" = Table.SelectRows(Source, each [Channel] = "Online")\nin\n    #"Kept Online"',
          },
        ),
        mcq("In `let A = 1, B = A + 1, C = B * 10 in B`, what does the query return?", ["1", "2", "20", "An error"], 1, "Only the expression after `in` is returned. C is defined but never used — M is lazy, so it isn't even calculated."),
        fill("Complete the skeleton.", "___\n    Source = Product\n___\n    Source", ["let", "in"], "Every Power Query query is a let … in expression: let lists the named steps (the Applied Steps pane), in says which step is the result. Steps are separated by commas, with no comma after the last one.", ["let", "in", "return", "begin"]),
        code({
          prompt: "Return the **Product** table unchanged, using a step named Source.",
          starter: "let\n    Source = \nin\n    Source",
          solution: "let\n    Source = Product\nin\n    Source",
          hints: ["The practice tables (Sales, Product, Customer, Date, Targets, RawOrders) are available by name."],
        }),
        mcq("What's wrong?\n\nlet\n    A = Sales,\n    B = Table.FirstN(A, 5),\nin\n    B", ["Nothing", "There's a comma after the last step", "Steps need semicolons", "B is a reserved word"], 1, "Commas go *between* steps, so the last step before `in` has no comma."),
      ]),
      lesson("Values: lists, records, tables", [
        concept(
          "Three building blocks",
          "- A **list** is an ordered series in braces: `{1, 2, 3}` or `{\"a\", \"b\"}`. Item 0 is `MyList{0}`.\n- A **record** is a set of named fields in square brackets: `[Name = \"Asha\", City = \"Bengaluru\"]`. Read a field with `MyRecord[City]`.\n- A **table** is rows of records sharing the same fields. `Sales{0}` is the first row (a record); `Sales[Quantity]` is a whole column (a list).",
          {
            analogy: "A list is a single column of numbers on a sticky note. A record is one filled-in form. A table is a stack of identical forms.",
          },
        ),
        match("Match the expression to what it returns.", [
          ["{1, 2, 3}", "A list"],
          ['[City = "Pune"]', "A record"],
          ["Sales{0}", "The first row as a record"],
          ["Sales[Quantity]", "A column as a list"],
        ]),
        code({
          prompt: "Return the **list** of all product names (the Product column of the Product table).",
          starter: "let\n    Source = Product,\n    Names = \nin\n    Names",
          solution: "let\n    Source = Product,\n    Names = Source[Product]\nin\n    Names",
          hints: ["Table[Column] returns a list."],
        }),
        code({
          prompt: "Return the **total quantity** sold: the sum of the Sales[Quantity] list.",
          starter: "let\n    Source = Sales,\n    Total = \nin\n    Total",
          solution: "let\n    Source = Sales,\n    Total = List.Sum(Source[Quantity])\nin\n    Total",
          hints: ["List.Sum(list)"],
        }),
        mcq("Positions in M lists start at…", ["0", "1", "It depends on the list", "-1"], 0, "M counts positions from 0, so MyList{0} is the first item and MyList{2} is the third. Excel and DAX count from 1, so this one is easy to mix up."),
      ]),
    ]),

    // ------------------------------------------------------------------ U2
    unit("Filtering & selecting", "Keep the rows and columns you need — the most common steps.", [
      lesson("Filtering rows", [
        concept(
          "Table.SelectRows + each",
          "`Table.SelectRows(table, each condition)` keeps rows where the condition is true. Inside `each`, `[Quantity]` means *this row's* Quantity. Combine conditions with `and`, `or`, `not`.",
          {
            analogy: "`each` is a bouncer checking every guest at the door. `[Quantity]` is the line on the guest's ticket he reads.",
            code: 'Table.SelectRows(Sales, each [Quantity] >= 3 and [Channel] = "Store")',
          },
        ),
        code({
          prompt: "Keep only Sales rows where Channel is \"Online\".",
          starter: "let\n    Source = Sales,\n    Online = \nin\n    Online",
          solution: 'let\n    Source = Sales,\n    Online = Table.SelectRows(Source, each [Channel] = "Online")\nin\n    Online',
          check: { mustUse: ["Table.SelectRows"] },
          hints: ['Table.SelectRows(Source, each [Channel] = "Online")'],
        }),
        code({
          prompt: "Keep Sales rows with Quantity of at least 4 **and** a Discount greater than 0.",
          starter: "let\n    Source = Sales,\n    Filtered = \nin\n    Filtered",
          solution: "let\n    Source = Sales,\n    Filtered = Table.SelectRows(Source, each [Quantity] >= 4 and [Discount] > 0)\nin\n    Filtered",
          hints: ["Use `and` between the two conditions."],
        }),
        mcq('Which keeps products that are **not** Black?', ['each [Color] != "Black"', 'each [Color] <> "Black"', 'each not [Color] == "Black"', 'each [Color] =/= "Black"'], 1, "M uses <> for 'not equal' (like Excel) and a single = for equal. There's no != or ==. Remember also that text comparisons are case-sensitive: \"black\" <> \"Black\"."),
        code({
          prompt: "Keep Customer rows whose Country is \"India\" or \"UK\".",
          starter: "let\n    Source = Customer,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Customer,\n    Kept = Table.SelectRows(Source, each [Country] = "India" or [Country] = "UK")\nin\n    Kept',
          hints: ["Use `or`. Or try List.Contains({\"India\", \"UK\"}, [Country])."],
        }),
      ]),
      lesson("Choosing columns", [
        match("Match the function to its effect.", [
          ["Table.SelectColumns", "Keep only the listed columns"],
          ["Table.RemoveColumns", "Drop the listed columns"],
          ["Table.RenameColumns", "Change column names"],
          ["Table.ReorderColumns", "Change column order"],
        ]),
        code({
          prompt: "From Product, keep only the Product, Category and UnitPrice columns.",
          starter: "let\n    Source = Product,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Product,\n    Kept = Table.SelectColumns(Source, {"Product", "Category", "UnitPrice"})\nin\n    Kept',
          hints: ["Column names go in a list: {\"Product\", \"Category\", \"UnitPrice\"}"],
        }),
        code({
          prompt: "From Customer, remove the Segment column, then rename Customer to \"Name\".",
          starter: "let\n    Source = Customer,\n    Removed = ,\n    Renamed = \nin\n    Renamed",
          solution: 'let\n    Source = Customer,\n    Removed = Table.RemoveColumns(Source, {"Segment"}),\n    Renamed = Table.RenameColumns(Removed, {{"Customer", "Name"}})\nin\n    Renamed',
          hints: ["RenameColumns takes a list of {old, new} pairs: {{\"Customer\", \"Name\"}}."],
        }),
        fill("Rename two columns at once.", 'Table.RenameColumns(Source, ___{"Product", "Item"}, {"UnitPrice", "Price"}___)', ["{", "}"], "A list of pairs is a list of lists: {{old, new}, {old, new}}.", ["{", "}", "[", "]", "(", ")"]),
      ]),
      lesson("Sorting and top rows", [
        concept("Sort, then take", "`Table.Sort(table, {{\"Col\", Order.Descending}})` sorts; `Table.FirstN(table, 5)` keeps the first 5 rows. Sort first, then FirstN, to get a top 5.", {
          code: 'let\n    Source = Product,\n    Sorted = Table.Sort(Source, {{"UnitPrice", Order.Descending}}),\n    Top3 = Table.FirstN(Sorted, 3)\nin\n    Top3',
        }),
        code({
          prompt: "Return the 3 most expensive products (all columns), most expensive first.",
          starter: "let\n    Source = Product,\n    Sorted = ,\n    Top3 = \nin\n    Top3",
          solution: 'let\n    Source = Product,\n    Sorted = Table.Sort(Source, {{"UnitPrice", Order.Descending}}),\n    Top3 = Table.FirstN(Sorted, 3)\nin\n    Top3',
          hints: ["Table.Sort(Source, {{\"UnitPrice\", Order.Descending}})"],
        }),
        code({
          prompt: "Sort Customer by Country ascending, then Customer ascending.",
          starter: "let\n    Source = Customer,\n    Sorted = \nin\n    Sorted",
          solution: 'let\n    Source = Customer,\n    Sorted = Table.Sort(Source, {{"Country", Order.Ascending}, {"Customer", Order.Ascending}})\nin\n    Sorted',
          hints: ["List two {column, order} pairs."],
        }),
        arrange("Build a step that removes duplicate categories.", ["Unique", "=", "Table.Distinct(", "Table.SelectColumns(Product, {\"Category\"})", ")"], ["Table.Group(", "List.Sum("], "Select the column, then Table.Distinct removes duplicate rows."),
      ]),
    ]),

    // ------------------------------------------------------------------ U3
    unit("Adding & transforming columns", "Custom columns, conditional logic and data types.", [
      lesson("Custom columns", [
        concept(
          "Table.AddColumn",
          "`Table.AddColumn(table, \"Name\", each expression, type number)` adds a column computed per row. The optional last argument sets its data type.",
          {
            analogy: "AddColumn is a new column on the form — each row fills it in by looking at its own other boxes.",
            code: 'Table.AddColumn(Sales, "Revenue", each [Quantity] * [UnitPrice], type number)',
          },
        ),
        code({
          prompt: "Add a column **Revenue** = Quantity × UnitPrice to Sales.",
          starter: "let\n    Source = Sales,\n    Added = \nin\n    Added",
          solution: 'let\n    Source = Sales,\n    Added = Table.AddColumn(Source, "Revenue", each [Quantity] * [UnitPrice], type number)\nin\n    Added',
          check: { mustUse: ["Table.AddColumn"] },
          hints: ['Table.AddColumn(Source, "Revenue", each [Quantity] * [UnitPrice], type number)'],
        }),
        code({
          prompt: "Add **Margin** = UnitPrice − UnitCost to Product, then keep only Product and Margin.",
          starter: "let\n    Source = Product,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Product,\n    Added = Table.AddColumn(Source, "Margin", each [UnitPrice] - [UnitCost], type number),\n    Kept = Table.SelectColumns(Added, {"Product", "Margin"})\nin\n    Kept',
          hints: ["Two steps: AddColumn, then SelectColumns."],
        }),
        mcq('What does `"ID-" & [ProductKey]` do when ProductKey is a number?', ["ID-1", "An error — & joins text, so convert first", "1", "null"], 1, "& only joins text to text, and M never converts types silently, so a number causes an error. Convert first: \"ID-\" & Text.From([ProductKey]). (Use Number.From for the opposite direction.)"),
        code({
          prompt: 'Add **Label** to Product = Category & ": " & Product, e.g. "Bikes: Road Bike". Keep only Label.',
          starter: "let\n    Source = Product,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Product,\n    Added = Table.AddColumn(Source, "Label", each [Category] & ": " & [Product], type text),\n    Kept = Table.SelectColumns(Added, {"Label"})\nin\n    Kept',
          hints: ["& joins text."],
        }),
      ]),
      lesson("Conditional columns", [
        concept("if … then … else", "`if [Quantity] >= 3 then \"Bulk\" else \"Single\"` — M's conditional is an expression, so it can sit right inside `each`. Chain with `else if`.", {
          code: 'Table.AddColumn(Product, "Band", each\n    if [UnitPrice] >= 500 then "Premium"\n    else if [UnitPrice] >= 50 then "Mid"\n    else "Budget", type text)',
        }),
        code({
          prompt: 'Add **Size** to Sales: "Bulk" when Quantity ≥ 3, else "Single". Keep OrderID and Size.',
          starter: "let\n    Source = Sales,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Sales,\n    Added = Table.AddColumn(Source, "Size", each if [Quantity] >= 3 then "Bulk" else "Single", type text),\n    Kept = Table.SelectColumns(Added, {"OrderID", "Size"})\nin\n    Kept',
          hints: ['each if [Quantity] >= 3 then "Bulk" else "Single"'],
        }),
        code({
          prompt: 'Add **Band** to Product: "Premium" (UnitPrice ≥ 500), "Mid" (≥ 50), else "Budget". Keep Product and Band.',
          starter: "let\n    Source = Product,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Product,\n    Added = Table.AddColumn(Source, "Band", each if [UnitPrice] >= 500 then "Premium" else if [UnitPrice] >= 50 then "Mid" else "Budget", type text),\n    Kept = Table.SelectColumns(Added, {"Product", "Band"})\nin\n    Kept',
          hints: ["Use else if for the middle band."],
        }),
        fill("Complete the conditional.", '___ [Discount] > 0 ___ "Discounted" ___ "Full price"', ["if", "then", "else"], "M's conditional is if … then … else, in lower case, and the else part is always required. Inside Table.AddColumn it goes after each: each if [Discount] > 0 then \"Discounted\" else \"Full price\".", ["if", "then", "else", "when", "?", ":"]),
      ]),
      lesson("Transforming existing columns", [
        concept("TransformColumns and types", "`Table.TransformColumns(t, {{\"Col\", each Text.Upper(_), type text}})` replaces a column's values in place. Here `_` is the cell value itself. `Table.TransformColumnTypes(t, {{\"Col\", type number}})` changes data types.", {
          analogy: "In AddColumn, `_` is the whole row (so you write [Col]). In TransformColumns, `_` is just the one cell being changed.",
          code: 'Table.TransformColumns(Product, {{"Product", Text.Upper, type text}})',
        }),
        code({
          prompt: "Make every Product name upper case in the Product table.",
          starter: "let\n    Source = Product,\n    Upper = \nin\n    Upper",
          solution: 'let\n    Source = Product,\n    Upper = Table.TransformColumns(Source, {{"Product", Text.Upper, type text}})\nin\n    Upper',
          check: { mustUse: ["Table.TransformColumns"] },
          hints: ['{{"Product", Text.Upper, type text}}'],
        }),
        code({
          prompt: "Increase every Product UnitPrice by 10% (multiply by 1.1), rounded to 2 decimals.",
          starter: "let\n    Source = Product,\n    Raised = \nin\n    Raised",
          solution: 'let\n    Source = Product,\n    Raised = Table.TransformColumns(Source, {{"UnitPrice", each Number.Round(_ * 1.1, 2), type number}})\nin\n    Raised',
          hints: ["each Number.Round(_ * 1.1, 2)"],
        }),
        code({
          prompt: "Add **Year** (from OrderDate, using Date.Year) to Sales and keep OrderID and Year.",
          starter: "let\n    Source = Sales,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Sales,\n    Added = Table.AddColumn(Source, "Year", each Date.Year([OrderDate]), Int64.Type),\n    Kept = Table.SelectColumns(Added, {"OrderID", "Year"})\nin\n    Kept',
          hints: ["Date.Year([OrderDate])"],
        }),
      ]),
    ]),

    // ------------------------------------------------------------------ U4
    unit("Cleaning messy data", "Fix spaces, case, blanks, bad numbers and gaps — RawOrders is your patient.", [
      lesson("Text clean-up", [
        concept(
          "Meet RawOrders",
          "RawOrders is a messy export: stray spaces (`\"  so-501 \"`), mixed case (`\"PRIYA NAIR \"`), amounts stored as text with commas (`\"1,200\"`), `\"n/a\"`, and Region only filled on the first row of each group.\n\nText.Trim removes outer spaces, Text.Proper capitalises Each Word, Text.Upper / Text.Lower change case.",
          { analogy: "Cleaning is laundry: sort (trim), wash (fix case), then fold into the right type." },
        ),
        code({
          prompt: "In RawOrders, trim and Proper-case CustomerName, and trim + upper-case OrderRef.",
          starter: "let\n    Source = RawOrders,\n    Cleaned = Table.TransformColumns(Source, {\n        \n    })\nin\n    Cleaned",
          solution: 'let\n    Source = RawOrders,\n    Cleaned = Table.TransformColumns(Source, {\n        {"CustomerName", each Text.Proper(Text.Trim(_)), type text},\n        {"OrderRef", each Text.Upper(Text.Trim(_)), type text}\n    })\nin\n    Cleaned',
          hints: ["Nest the functions: Text.Proper(Text.Trim(_))", "Pass two {column, function, type} items in the list."],
        }),
        code({
          prompt: "Proper-case the Status column in RawOrders (so \"CANCELLED\" becomes \"Cancelled\").",
          starter: "let\n    Source = RawOrders,\n    Fixed = \nin\n    Fixed",
          solution: 'let\n    Source = RawOrders,\n    Fixed = Table.TransformColumns(Source, {{"Status", Text.Proper, type text}})\nin\n    Fixed',
          hints: ["Text.Proper can be passed directly — no each needed."],
        }),
        mcq('What does Text.Trim("  so-501 ") return?', ['"so-501"', '"  so-501"', '"so-501 "', '"SO-501"'], 0, "Text.Trim removes spaces from the start and end only. Spaces inside the text and the capitals stay as they are, so add Text.Upper or Text.Proper if you also need consistent case."),
      ]),
      lesson("Gaps and bad values", [
        concept("Fill down & replace", "`Table.FillDown(t, {\"Region\"})` copies the last non-null value into the nulls below it. `Table.ReplaceValue(t, \"n/a\", \"\", Replacer.ReplaceValue, {\"Amount\"})` swaps exact values.", {
          analogy: "FillDown is the ditto mark (〃) in an old ledger — 'same as above'.",
        }),
        code({
          prompt: "Fill down the Region column in RawOrders.",
          starter: "let\n    Source = RawOrders,\n    Filled = \nin\n    Filled",
          solution: 'let\n    Source = RawOrders,\n    Filled = Table.FillDown(Source, {"Region"})\nin\n    Filled',
          check: { mustUse: ["Table.FillDown"] },
          hints: ['Table.FillDown(Source, {"Region"})'],
        }),
        concept("try … otherwise", "Converting `\"n/a\"` to a number throws an error. `try Number.From(_) otherwise null` turns failures into null instead of breaking the refresh.", {
          code: 'Table.TransformColumns(RawOrders, {{"Amount", each try Number.From(_) otherwise null, type nullable number}})',
        }),
        code({
          prompt: "Convert RawOrders[Amount] to numbers (\"1,200\" → 1200); anything that can't convert becomes null.",
          starter: "let\n    Source = RawOrders,\n    Amounts = \nin\n    Amounts",
          solution: 'let\n    Source = RawOrders,\n    Amounts = Table.TransformColumns(Source, {{"Amount", each try Number.From(_) otherwise null, type nullable number}})\nin\n    Amounts',
          check: { mustUse: ["try"] },
          hints: ["Number.From handles the thousands comma; wrap it in try … otherwise null."],
        }),
        code({
          prompt: "Full clean: fill down Region, convert Amount to numbers (failures → null), then remove rows where Amount is null.",
          starter: "let\n    Source = RawOrders,\n    Filled = ,\n    Amounts = ,\n    Valid = \nin\n    Valid",
          solution: 'let\n    Source = RawOrders,\n    Filled = Table.FillDown(Source, {"Region"}),\n    Amounts = Table.TransformColumns(Filled, {{"Amount", each try Number.From(_) otherwise null, type nullable number}}),\n    Valid = Table.SelectRows(Amounts, each [Amount] <> null)\nin\n    Valid',
          hints: ["Last step: Table.SelectRows(Amounts, each [Amount] <> null)"],
        }),
      ]),
      lesson("Types and dates from text", [
        concept("TransformColumnTypes", "`Table.TransformColumnTypes(t, {{\"OrderDate\", type date}, {\"Qty\", Int64.Type}})` converts text to real types. Do this **after** cleaning, otherwise bad text causes errors.", {
          code: 'Table.TransformColumnTypes(RawOrders, {{"OrderDate", type date}})',
        }),
        code({
          prompt: "Convert RawOrders[OrderDate] to a date and add **Month** (Date.MonthName). Keep OrderRef and Month.",
          starter: "let\n    Source = RawOrders,\n    Typed = ,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = RawOrders,\n    Typed = Table.TransformColumnTypes(Source, {{"OrderDate", type date}}),\n    Added = Table.AddColumn(Typed, "Month", each Date.MonthName([OrderDate]), type text),\n    Kept = Table.SelectColumns(Added, {"OrderRef", "Month"})\nin\n    Kept',
          hints: ["Date.MonthName([OrderDate])"],
        }),
        mcq("Why convert types in Power Query rather than leave everything as text?", ["Text is smaller", "Types let the model sum, sort and filter correctly, and catch bad data early", "Power BI can't load text", "It's only cosmetic"], 1, "Numbers stored as text can't be summed; dates as text sort alphabetically."),
      ]),
    ]),

    // ------------------------------------------------------------------ U5
    unit("Grouping & reshaping", "Group By, Unpivot and Pivot.", [
      lesson("Table.Group", [
        concept(
          "Group By",
          "`Table.Group(t, {\"Channel\"}, {{\"Qty\", each List.Sum([Quantity]), type number}})` makes one row per Channel. Inside `each`, `_` is the sub-table of that group, so `[Quantity]` is that group's Quantity column (a list).",
          {
            analogy: "Group By is sorting receipts into envelopes by shop, then writing the total on each envelope.",
            code: 'Table.Group(Sales, {"Channel"}, {\n    {"Qty", each List.Sum([Quantity]), type number},\n    {"Lines", each Table.RowCount(_), Int64.Type}\n})',
          },
        ),
        code({
          prompt: "Group Sales by Channel with **Qty** = total Quantity.",
          starter: "let\n    Source = Sales,\n    Grouped = \nin\n    Grouped",
          solution: 'let\n    Source = Sales,\n    Grouped = Table.Group(Source, {"Channel"}, {{"Qty", each List.Sum([Quantity]), type number}})\nin\n    Grouped',
          check: { mustUse: ["Table.Group"] },
          hints: ['{{"Qty", each List.Sum([Quantity]), type number}}'],
        }),
        code({
          prompt: "Group Product by Category with **Products** = row count and **Avg Price** = average UnitPrice.",
          starter: "let\n    Source = Product,\n    Grouped = \nin\n    Grouped",
          solution: 'let\n    Source = Product,\n    Grouped = Table.Group(Source, {"Category"}, {{"Products", each Table.RowCount(_), Int64.Type}, {"Avg Price", each List.Average([UnitPrice]), type number}})\nin\n    Grouped',
          hints: ["Two aggregations in the list.", "Table.RowCount(_) counts rows in the group."],
        }),
        code({
          prompt: "Group Sales by CustomerKey and Channel with **Lines** = number of rows, sorted by CustomerKey then Channel.",
          starter: "let\n    Source = Sales,\n    Grouped = ,\n    Sorted = \nin\n    Sorted",
          solution: 'let\n    Source = Sales,\n    Grouped = Table.Group(Source, {"CustomerKey", "Channel"}, {{"Lines", each Table.RowCount(_), Int64.Type}}),\n    Sorted = Table.Sort(Grouped, {{"CustomerKey", Order.Ascending}, {"Channel", Order.Ascending}})\nin\n    Sorted',
          hints: ["Group keys can be several columns."],
        }),
      ]),
      lesson("Unpivot and pivot", [
        concept(
          "Wide → long",
          "Targets has one column per quarter (Q1…Q4). Models prefer **long** data: one row per Category, Year and Quarter. `Table.UnpivotOtherColumns(t, {\"Category\", \"Year\"}, \"Quarter\", \"Target\")` turns every other column into Attribute/Value rows.",
          { analogy: "Unpivot is taking a calendar grid off the wall and writing each square as its own line in a diary." },
        ),
        code({
          prompt: "Unpivot Targets so you get columns Category, Year, Quarter, Target.",
          starter: "let\n    Source = Targets,\n    Unpivoted = \nin\n    Unpivoted",
          solution: 'let\n    Source = Targets,\n    Unpivoted = Table.UnpivotOtherColumns(Source, {"Category", "Year"}, "Quarter", "Target")\nin\n    Unpivoted',
          check: { mustUse: ["Table.UnpivotOtherColumns"] },
          hints: ["Keep Category and Year; name the new columns Quarter and Target."],
        }),
        code({
          prompt: "Unpivot Targets, then group by Category and Year with **Annual Target** = sum of Target.",
          starter: "let\n    Source = Targets,\n    Unpivoted = ,\n    Grouped = \nin\n    Grouped",
          solution: 'let\n    Source = Targets,\n    Unpivoted = Table.UnpivotOtherColumns(Source, {"Category", "Year"}, "Quarter", "Target"),\n    Grouped = Table.Group(Unpivoted, {"Category", "Year"}, {{"Annual Target", each List.Sum([Target]), type number}})\nin\n    Grouped',
          hints: ["Two steps: unpivot, then group."],
        }),
        concept("Long → wide", "`Table.Pivot(t, {\"Online\", \"Store\"}, \"Channel\", \"Qty\", List.Sum)` spreads the Channel values into columns, aggregating Qty.", {
          code: 'Table.Pivot(Table.SelectColumns(Sales, {"ProductKey", "Channel", "Quantity"}), {"Online", "Store"}, "Channel", "Quantity", List.Sum)',
        }),
        code({
          prompt: "Make a table of ProductKey with columns Online and Store holding total Quantity. Sort by ProductKey.",
          starter: "let\n    Source = Table.SelectColumns(Sales, {\"ProductKey\", \"Channel\", \"Quantity\"}),\n    Pivoted = ,\n    Sorted = \nin\n    Sorted",
          solution: 'let\n    Source = Table.SelectColumns(Sales, {"ProductKey", "Channel", "Quantity"}),\n    Pivoted = Table.Pivot(Source, {"Online", "Store"}, "Channel", "Quantity", List.Sum),\n    Sorted = Table.Sort(Pivoted, {{"ProductKey", Order.Ascending}})\nin\n    Sorted',
          hints: ['Table.Pivot(Source, {"Online", "Store"}, "Channel", "Quantity", List.Sum)'],
        }),
      ]),
    ]),

    // ------------------------------------------------------------------ U6
    unit("Merging & appending", "Combine queries side by side (merge) or stacked (append).", [
      lesson("Merge queries", [
        concept(
          "NestedJoin + Expand",
          "A merge is two steps. `Table.NestedJoin(Sales, {\"ProductKey\"}, Product, {\"ProductKey\"}, \"P\", JoinKind.LeftOuter)` adds a column of little matching tables. `Table.ExpandTableColumn(t, \"P\", {\"Category\"})` unpacks the columns you want.",
          {
            analogy: "NestedJoin staples the matching Product card to each sales slip. Expand copies the details you need off the card onto the slip.",
          },
        ),
        code({
          prompt: "Merge Sales with Product on ProductKey (left outer) and expand Product's Category and Color.",
          starter: "let\n    Source = Sales,\n    Merged = ,\n    Expanded = \nin\n    Expanded",
          solution: 'let\n    Source = Sales,\n    Merged = Table.NestedJoin(Source, {"ProductKey"}, Product, {"ProductKey"}, "P", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, "P", {"Category", "Color"})\nin\n    Expanded',
          check: { mustUse: ["Table.NestedJoin", "Table.ExpandTableColumn"] },
          hints: ["NestedJoin, then ExpandTableColumn(Merged, \"P\", {\"Category\", \"Color\"})"],
        }),
        code({
          prompt: "Total Quantity by Country: merge Sales with Customer on CustomerKey, expand Country, group by Country with **Qty**.",
          starter: "let\n    Source = Sales,\n    Merged = ,\n    Expanded = ,\n    Grouped = \nin\n    Grouped",
          solution: 'let\n    Source = Sales,\n    Merged = Table.NestedJoin(Source, {"CustomerKey"}, Customer, {"CustomerKey"}, "C", JoinKind.LeftOuter),\n    Expanded = Table.ExpandTableColumn(Merged, "C", {"Country"}),\n    Grouped = Table.Group(Expanded, {"Country"}, {{"Qty", each List.Sum([Quantity]), type number}})\nin\n    Grouped',
          hints: ["Merge → expand → group."],
        }),
        match("Match the join kind.", [
          ["JoinKind.LeftOuter", "All left rows, matches where found"],
          ["JoinKind.Inner", "Only rows that match on both sides"],
          ["JoinKind.LeftAnti", "Left rows with NO match"],
          ["JoinKind.FullOuter", "Everything from both sides"],
        ]),
        code({
          prompt: "Find products that were never sold: left-anti join Product to Sales on ProductKey, then keep only the Product column.",
          starter: "let\n    Source = Product,\n    Anti = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Source = Product,\n    Anti = Table.NestedJoin(Source, {"ProductKey"}, Sales, {"ProductKey"}, "S", JoinKind.LeftAnti),\n    Kept = Table.SelectColumns(Anti, {"Product"})\nin\n    Kept',
          hints: ["JoinKind.LeftAnti keeps rows without a match."],
        }),
      ]),
      lesson("Append queries", [
        concept("Table.Combine", "`Table.Combine({t1, t2})` stacks tables. Columns are matched by **name**; missing ones become null.", {
          analogy: "Appending is putting this month's ledger pages behind last month's in the same binder.",
          code: 'Table.Combine({Table.FirstN(Customer, 2), Table.LastN(Customer, 2)})',
        }),
        code({
          prompt: "Append Indian customers and German customers into one table (Customer rows where Country is India, then Germany).",
          starter: "let\n    India = ,\n    Germany = ,\n    Combined = \nin\n    Combined",
          solution: 'let\n    India = Table.SelectRows(Customer, each [Country] = "India"),\n    Germany = Table.SelectRows(Customer, each [Country] = "Germany"),\n    Combined = Table.Combine({India, Germany})\nin\n    Combined',
          check: { mustUse: ["Table.Combine"] },
          hints: ["Table.Combine({India, Germany})"],
        }),
        mcq("You append two tables whose columns are named Qty and Quantity. What happens?", ["They're matched by position", "You get both columns, each null where the other table had it", "Error", "Qty is renamed automatically"], 1, "Table.Combine matches columns by name, not position. Qty and Quantity are different names, so you get both columns, each null for the other table's rows. Rename one first (Table.RenameColumns) so they line up."),
      ]),
    ]),

    // ------------------------------------------------------------------ U7
    unit("Functions & lists", "Write your own functions and transform lists like a pro.", [
      lesson("Custom functions", [
        concept(
          "(x) => …",
          "A function is written `(x) => x * 2`. `each [Qty] * 2` is just shorthand for `(_) => _[Qty] * 2`. Store a function in a step and call it like any library function.",
          {
            analogy: "A function is a stamp you carve once and press on as many rows as you like.",
            code: 'let\n    AddTax = (amount as number) as number => amount * 1.18,\n    Result = Table.AddColumn(Product, "Price incl. GST", each AddTax([UnitPrice]), type number)\nin\n    Result',
          },
        ),
        code({
          prompt: "Write a function **AddTax** (amount × 1.18) and use it to add **Price incl. GST** to Product. Keep Product and Price incl. GST.",
          starter: "let\n    AddTax = ,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    AddTax = (amount as number) as number => amount * 1.18,\n    Added = Table.AddColumn(Product, "Price incl. GST", each AddTax([UnitPrice]), type number),\n    Kept = Table.SelectColumns(Added, {"Product", "Price incl. GST"})\nin\n    Kept',
          hints: ["AddTax = (amount) => amount * 1.18"],
        }),
        fill("`each [Qty] > 2` is shorthand for…", "(___) => ___[Qty] > 2", ["_", "_"], "each introduces a function whose single parameter is named _.", ["_", "x", "row", "it"]),
        code({
          prompt: "Write **Initials** = (name) => first letters of the first two words, e.g. \"Asha Rao\" → \"AR\". Add it as a column to Customer and keep Customer and Initials.",
          starter: "let\n    Initials = (name as text) as text =>\n        let\n            Parts = Text.Split(name, \" \")\n        in\n            ,\n    Added = ,\n    Kept = \nin\n    Kept",
          solution: 'let\n    Initials = (name as text) as text =>\n        let\n            Parts = Text.Split(name, " ")\n        in\n            Text.Start(Parts{0}, 1) & Text.Start(Parts{1}, 1),\n    Added = Table.AddColumn(Customer, "Initials", each Initials([Customer]), type text),\n    Kept = Table.SelectColumns(Added, {"Customer", "Initials"})\nin\n    Kept',
          hints: ["Parts{0} is the first word; Text.Start(word, 1) is its first letter."],
        }),
      ]),
      lesson("List power tools", [
        match("Match the list function.", [
          ["List.Transform", "Apply a function to every item"],
          ["List.Select", "Keep items that pass a test"],
          ["List.Accumulate", "Fold a list into one value"],
          ["List.Distinct", "Remove duplicate items"],
        ]),
        code({
          prompt: "Return the list of distinct product **colors**, sorted A→Z.",
          starter: "let\n    Colors = \nin\n    Colors",
          solution: "let\n    Colors = List.Sort(List.Distinct(Product[Color]))\nin\n    Colors",
          hints: ["List.Sort(List.Distinct(Product[Color]))"],
        }),
        code({
          prompt: "Return the list of product names longer than 6 characters, in upper case.",
          starter: "let\n    Long = ,\n    Upper = \nin\n    Upper",
          solution: "let\n    Long = List.Select(Product[Product], each Text.Length(_) > 6),\n    Upper = List.Transform(Long, Text.Upper)\nin\n    Upper",
          hints: ["List.Select then List.Transform."],
        }),
        code({
          prompt: "Use **List.Accumulate** to compute the total value of stock if you held 1 of every product: sum of Product[UnitPrice]. Return a single number.",
          starter: "let\n    Total = \nin\n    Total",
          solution: "let\n    Total = List.Accumulate(Product[UnitPrice], 0, (state, current) => state + current)\nin\n    Total",
          check: { mustUse: ["List.Accumulate"] },
          hints: ["List.Accumulate(list, seed, (state, current) => state + current)"],
        }),
      ]),
    ]),
    ...mBusinessUnits,
    ...mAdvancedUnits,
  ],
);
