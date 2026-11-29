import { code, concept, fill, lesson, mcq, unit } from "./types";

/*
 * Advanced Power Query: error cells and try/otherwise, list loops
 * (List.Accumulate / List.Generate), dynamic column handling, the
 * combine-files pattern, and the ideas behind folding and parameters.
 */

const CLEAN_AMOUNT = 'Source = RawOrders,\n    NoCommas = Table.TransformColumns(Source, {{"Amount", each Text.Remove(_, ","), type text}}),\n    Typed = Table.TransformColumnTypes(NoCommas, {{"Amount", type number}})';
const FILES =
  'Files = #table({"Name", "Content"}, {\n        {"online.csv", Table.SelectRows(Sales, each [Channel] = "Online")},\n        {"store.csv", Table.SelectRows(Sales, each [Channel] = "Store")}\n    })';
const LOAN = `let
    Schedule = List.Generate(
        () => [Month = 0, Balance = 5000],
        each [Balance] > 0,
        each [Month = [Month] + 1, Balance = Number.Round([Balance] * 1.01 - 900, 2)]
    ),
    Result = Table.FromRecords(Schedule)
in
    Result`;

export const mAdvancedUnits = [
  unit("Advanced Power Query", "Error cells and try/otherwise, loops with List.Accumulate and List.Generate, dynamic columns, combining files, folding and parameters.", [
    lesson("Errors without tears", [
      concept(
        "Error cells",
        "When Power Query can't convert a value, e.g. \"n/a\" to a number, it doesn't stop the whole query. That **one cell** becomes an `Error`. You then decide what to do:\n\n- **Inspect**: `Table.SelectRowsWithErrors(t, {\"Amount\"})` keeps only the broken rows.\n- **Repair**: `Table.ReplaceErrorValues(t, {{\"Amount\", null}})` swaps errors for a value.\n- **Remove**: `Table.RemoveRowsWithErrors(t, {\"Amount\"})` drops them.\n\nAn error cell only breaks things when something reads it, like a sum over the column.",
        {
          analogy: "A factory line with quality control. A faulty item gets a red tag instead of stopping the line; at the end you inspect, repair or scrap the tagged ones.",
          code: `let\n    ${CLEAN_AMOUNT},\n    Problems = Table.SelectRowsWithErrors(Typed, {"Amount"})\nin\n    Problems`,
        },
      ),
      code({
        prompt: "RawOrders' Amount is text like \"1,200\" and \"n/a\". The starter removes commas and changes the type. Add a step **Problems** that keeps only the rows whose Amount is an error, then return just OrderRef and CustomerName.",
        starter: `let\n    ${CLEAN_AMOUNT},\n    Problems = ,\n    Result = \nin\n    Result`,
        solution: `let\n    ${CLEAN_AMOUNT},\n    Problems = Table.SelectRowsWithErrors(Typed, {"Amount"}),\n    Result = Table.SelectColumns(Problems, {"OrderRef", "CustomerName"})\nin\n    Result`,
        check: { mustUse: ["Table.SelectRowsWithErrors"] },
        hints: ['Table.SelectRowsWithErrors(Typed, {"Amount"})', 'Table.SelectColumns(Problems, {"OrderRef", "CustomerName"})'],
        explain: "Only so-503 (\"n/a\") fails. The blank Amount became null, which isn't an error.",
      }),
      code({
        prompt: "A sum over a column with an error cell fails. Replace Amount errors with **0**, then return the total with `List.Sum(Fixed[Amount])`.",
        starter: `let\n    ${CLEAN_AMOUNT},\n    Total = List.Sum(Typed[Amount])\nin\n    Total`,
        solution: `let\n    ${CLEAN_AMOUNT},\n    Fixed = Table.ReplaceErrorValues(Typed, {{"Amount", 0}}),\n    Total = List.Sum(Fixed[Amount])\nin\n    Total`,
        check: { mustUse: ["Table.ReplaceErrorValues"] },
        hints: ['Fixed = Table.ReplaceErrorValues(Typed, {{"Amount", 0}})', "Then sum Fixed[Amount]."],
      }),
      concept(
        "try … otherwise",
        "`try expression otherwise fallback` evaluates the expression and uses the fallback if it fails. Without `otherwise`, `try` returns a record: `[HasError = true, Error = …]` or `[HasError = false, Value = …]`, which is handy for flagging rows for review instead of hiding the problem.",
        {
          analogy: "A seatbelt. The trip carries on normally; it only matters when something goes wrong, and then it decides what happens next.",
          code: 'Table.AddColumn(Source, "NeedsReview", each (try Number.From([Amount]))[HasError], type logical)',
        },
      ),
      code({
        prompt: "On RawOrders, add **AmountClean** = the Amount with commas removed converted to a number, or null if that fails (try … otherwise), and **NeedsReview** = whether that conversion failed (`[HasError]`). Return OrderRef, AmountClean and NeedsReview.",
        starter: 'let\n    Source = RawOrders,\n    Clean = ,\n    Flag = ,\n    Result = Table.SelectColumns(Flag, {"OrderRef", "AmountClean", "NeedsReview"})\nin\n    Result',
        solution:
          'let\n    Source = RawOrders,\n    Clean = Table.AddColumn(Source, "AmountClean", each try Number.From(Text.Remove([Amount], ",")) otherwise null, type number),\n    Flag = Table.AddColumn(Clean, "NeedsReview", each (try Number.From(Text.Remove([Amount], ",")))[HasError], type logical),\n    Result = Table.SelectColumns(Flag, {"OrderRef", "AmountClean", "NeedsReview"})\nin\n    Result',
        check: { mustUse: ["try", "otherwise", "HasError"] },
        hints: ['each try Number.From(Text.Remove([Amount], ",")) otherwise null', "each (try Number.From(Text.Remove([Amount], \",\")))[HasError]"],
      }),
      mcq(
        "Why might you prefer flagging errors (NeedsReview) over Table.RemoveRowsWithErrors?",
        ["Removing rows is slower", "Removed rows vanish silently from totals; a flag keeps them visible so someone can fix the source", "RemoveRowsWithErrors doesn't work on text", "Flags fold to the source"],
        1,
        "Silently dropping bad rows makes totals quietly wrong. Flag, report and fix upstream when the numbers matter.",
      ),
    ]),
    lesson("Loops with lists", [
      concept(
        "List.Accumulate and List.Generate",
        "M has no for-loop, but two list functions do the job:\n\n- `List.Accumulate(list, seed, (state, current) => …)` walks a list and carries a running **state**, like a total.\n- `List.Generate(initial, condition, next)` keeps producing values while the condition holds, which suits schedules and simulations.",
        {
          analogy: "List.Accumulate is a snowball rolling down a hill, picking up each item as it passes. List.Generate is a vending machine that keeps dispensing until it's empty.",
          code: "List.Accumulate({1..12}, 10000, (state, current) => state * 1.04)",
        },
      ),
      code({
        prompt: "Plan: revenue of 10,000 a month growing 4% every month. Use List.Accumulate over `{1..12}` to return the monthly revenue after 12 months of growth.",
        starter: "let\n    Result = \nin\n    Result",
        solution: "let\n    Result = List.Accumulate({1..12}, 10000, (state, current) => state * 1.04)\nin\n    Result",
        check: { mustUse: ["List.Accumulate"] },
        hints: ["List.Accumulate({1..12}, 10000, (state, current) => …)", "Each step multiplies the state by 1.04."],
      }),
      code({
        prompt: "Pedal & Co borrows 5,000 at 1% interest a month and repays 900 a month. Use List.Generate to build the schedule: start at Month 0 with Balance 5000; while Balance > 0, the next record is Month + 1 and Balance = Number.Round(Balance × 1.01 − 900, 2). Return it as a table with `Table.FromRecords`.",
        starter: "let\n    Schedule = ,\n    Result = Table.FromRecords(Schedule)\nin\n    Result",
        solution: LOAN,
        check: { mustUse: ["List.Generate"] },
        hints: ["List.Generate(() => [Month = 0, Balance = 5000], each [Balance] > 0, each [Month = …, Balance = …])", "Inside the third function, [Month] and [Balance] are the previous record's fields."],
        explain: "Six payments clear it: the last row is month 5 with about 664 left, and the next step would go below zero.",
      }),
      fill("Complete the running product.", "List.Accumulate({2, 3, 4}, 1, (state, current) => ___)", ["state * current"], "The function gets the state so far and the current item, and returns the new state.", ["state * current", "state + 1", "current", "List.Sum(state)"]),
    ]),
    lesson("Dynamic and reusable queries", [
      concept(
        "Don't hard-code column names",
        "A query that lists every column by name breaks the day the source adds one. Ask the table instead:\n\n- `Table.ColumnNames(t)` lists the columns.\n- `List.Select` keeps the ones you want, e.g. the text columns.\n- `List.Transform` turns names into the `{name, function, type}` lists that Table.TransformColumns expects.",
        {
          analogy: "Addressing a letter \"To the occupant\" rather than by name: it still arrives after people move house.",
          code: 'TextCols = List.Select(Table.ColumnNames(Source), each Value.Is(Table.Column(Source, _){0}, type text)),\nTrimmed = Table.TransformColumns(Source, List.Transform(TextCols, each {_, Text.Trim, type text}))',
        },
      ),
      code({
        prompt: "Trim every **text** column of RawOrders without naming them: find the text columns (check each column's first value with `Value.Is(…, type text)`), then Table.TransformColumns with a list built by List.Transform.",
        starter: 'let\n    Source = RawOrders,\n    Trimmed = Table.TransformColumns(Source, {{"CustomerName", Text.Trim, type text}})\nin\n    Trimmed',
        solution:
          'let\n    Source = RawOrders,\n    TextCols = List.Select(Table.ColumnNames(Source), each Value.Is(Table.Column(Source, _){0}, type text)),\n    Trimmed = Table.TransformColumns(Source, List.Transform(TextCols, each {_, Text.Trim, type text}))\nin\n    Trimmed',
        check: { mustUse: ["Table.ColumnNames", "List.Transform"] },
        hints: ["Table.Column(Source, _){0} is the first value of the column named _.", "List.Transform(TextCols, each {_, Text.Trim, type text})"],
      }),
      concept(
        "The combine-files pattern",
        "Get data → Folder gives a table with one row per file and a **Content** column. Power BI's \"Combine files\" expands every file into one table and keeps the file name, so you know where each row came from. The robust way to expand reads the column names from the first file instead of typing them.",
        {
          analogy: "Tipping several labelled boxes onto one table but writing the box label on each item first.",
          code: 'Expanded = Table.ExpandTableColumn(Files, "Content", Table.ColumnNames(Files{0}[Content]))',
        },
      ),
      code({
        prompt: "`Files` stands in for a folder of two CSV extracts. Expand **every** column of the Content tables, reading the names from the first file, and return `Table.ColumnNames(Expanded)`.",
        starter: `let\n    ${FILES},\n    Expanded = Table.ExpandTableColumn(Files, "Content", {"OrderID", "Quantity"}),\n    Result = Table.ColumnNames(Expanded)\nin\n    Result`,
        solution: `let\n    ${FILES},\n    Expanded = Table.ExpandTableColumn(Files, "Content", Table.ColumnNames(Files{0}[Content])),\n    Result = Table.ColumnNames(Expanded)\nin\n    Result`,
        check: { mustUse: ["Table.ColumnNames"] },
        hints: ["Files{0} is the first row; Files{0}[Content] is its table.", "Table.ColumnNames(Files{0}[Content])"],
      }),
      concept(
        "Query folding, parameters, buffering",
        "- **Query folding**: on a database source, Power Query translates your steps into one SQL query so the database does the work. Filters, column selection and grouping usually fold; some steps (an index column, many custom functions) stop folding, and every step after them runs on your machine. Right-click a step → *View Native Query* to check.\n- **Parameters** (Manage Parameters) hold server names, file paths or dates in one place. Incremental refresh needs two date parameters named `RangeStart` and `RangeEnd`.\n- `Table.Buffer` loads a table into memory once, which helps when a later step reads it repeatedly. It also stops folding.",
        { analogy: "Folding is ordering from a restaurant kitchen instead of buying ingredients and cooking at home: put the order (filters) in early so the kitchen (database) does the heavy lifting." },
      ),
      mcq(
        "On a SQL Server source, which step most likely stops query folding for the steps after it?",
        ["Filtering rows on OrderDate", "Removing columns", "Adding an index column", "Grouping by Category"],
        2,
        "Filters, column removal and grouping translate to SQL. An index column has no direct SQL equivalent here, so later steps run locally. Put foldable steps first.",
      ),
      mcq(
        "Incremental refresh needs which parameters?",
        ["StartDate and EndDate", "RangeStart and RangeEnd (Date/Time), used to filter the date column", "Year and Month", "Any two text parameters"],
        1,
        "Power BI swaps RangeStart/RangeEnd values per partition, so only recent data is refreshed. The filter on them must fold.",
      ),
    ]),
  ]),
];
