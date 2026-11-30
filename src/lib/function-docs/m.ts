export const M_DOCS = `
#date(year as number, month as number, day as number) as date — Creates a date value.
  year: The year, e.g. 2024.
  month: 1–12.
  day: 1–31.
#datetime(year as number, month as number, day as number, hour as number, minute as number, second as number) as datetime — Creates a date-time value.
  year: The year.
  month: 1–12.
  day: 1–31.
  hour: 0–23.
  minute: 0–59.
  second: 0–59.
#duration(days as number, hours as number, minutes as number, seconds as number) as duration — Creates a duration, e.g. #duration(7, 0, 0, 0) for a week.
  days: Number of days.
  hours: Number of hours.
  minutes: Number of minutes.
  seconds: Number of seconds.
#table(columns as list, rows as list) as table — Builds a table from a list of column names and a list of rows.
  columns: Column names, e.g. {"Name", "Amount"}.
  rows: A list of row lists, e.g. {{"a", 1}, {"b", 2}}.
Character.FromNumber(number as nullable number) as nullable text — The character for a Unicode number, e.g. 10 is a line feed.
  number: The character code.
Combiner.CombineTextByDelimiter(delimiter as text, optional quoteStyle as nullable number) as function — A combiner function that joins texts with a delimiter (used by Table.CombineColumns).
  delimiter: Text placed between the parts.
  quoteStyle: How quotes are handled.
Currency.From(value as any, optional culture as nullable text) as nullable number — Converts a value to a currency (fixed decimal) number.
  value: The value to convert.
  culture: Optional culture, e.g. "en-US".
Date.AddDays(dateTime as any, numberOfDays as number) as any — Adds days to a date.
  dateTime: The date.
  numberOfDays: Days to add; negative to subtract.
Date.AddMonths(dateTime as any, numberOfMonths as number) as any — Adds months to a date.
  dateTime: The date.
  numberOfMonths: Months to add.
Date.AddQuarters(dateTime as any, numberOfQuarters as number) as any — Adds quarters to a date.
  dateTime: The date.
  numberOfQuarters: Quarters to add.
Date.AddYears(dateTime as any, numberOfYears as number) as any — Adds years to a date.
  dateTime: The date.
  numberOfYears: Years to add.
Date.Day(dateTime as any) as nullable number — The day of the month.
  dateTime: The date.
Date.DayOfWeek(dateTime as any, optional firstDayOfWeek as nullable number) as nullable number — Day of the week, 0-based.
  dateTime: The date.
  firstDayOfWeek: Day.Monday, Day.Sunday…
Date.DayOfWeekName(date as any, optional culture as nullable text) — The weekday's name, e.g. "Monday".
  date: The date.
  culture: Optional culture.
Date.DayOfYear(dateTime as any) as nullable number — Day number within the year (1–366).
  dateTime: The date.
Date.EndOfMonth(dateTime as any) as any — The last day of the month.
  dateTime: The date.
Date.EndOfYear(dateTime as any) as any — The last moment of the year.
  dateTime: The date.
Date.From(value as any, optional culture as nullable text) as nullable date — Converts a value (text, number, datetime) to a date.
  value: The value to convert.
  culture: Optional culture for text.
Date.FromText(text as nullable text, optional options as any) as nullable date — Parses text into a date.
  text: The text, e.g. "2024-03-01".
  options: Optional format or culture.
Date.IsInPreviousNDays(dateTime as any, days as number) as nullable logical — TRUE if the date falls in the previous n days.
  dateTime: The date.
  days: How many days back.
Date.Month(dateTime as any) as nullable number — The month (1–12).
  dateTime: The date.
Date.MonthName(date as any, optional culture as nullable text) as nullable text — The month's name, e.g. "March".
  date: The date.
  culture: Optional culture.
Date.QuarterOfYear(dateTime as any) as nullable number — The quarter (1–4).
  dateTime: The date.
Date.StartOfMonth(dateTime as any) as any — The first day of the month.
  dateTime: The date.
Date.StartOfQuarter(dateTime as any) as any — The first day of the quarter.
  dateTime: The date.
Date.StartOfWeek(dateTime as any, optional firstDayOfWeek as nullable number) as any — The first day of the week.
  dateTime: The date.
  firstDayOfWeek: Day.Monday (default depends on culture).
Date.StartOfYear(dateTime as any) as any — The first day of the year.
  dateTime: The date.
Date.ToText(date as nullable date, optional options as any, optional culture as nullable text) as nullable text — Formats a date as text, e.g. [Format = "yyyy-MM"].
  date: The date.
  options: A format record or text, e.g. [Format = "MMM yyyy"].
  culture: Optional culture.
Date.WeekOfYear(dateTime as any, optional firstDayOfWeek as nullable number) as nullable number — Week number within the year.
  dateTime: The date.
  firstDayOfWeek: Day.Monday, Day.Sunday…
Date.Year(dateTime as any) as nullable number — The year.
  dateTime: The date.
DateTime.Date(dateTime as any) as nullable date — The date part of a date-time.
  dateTime: The date-time.
DateTime.From(value as any, optional culture as nullable text) as nullable datetime — Converts a value to a date-time.
  value: The value to convert.
  culture: Optional culture.
DateTime.LocalNow() as datetime — The current local date and time.
Decimal.From(value as any, optional culture as nullable text) as nullable number — Converts a value to a decimal number.
  value: The value to convert.
  culture: Optional culture.
Duration.Days(duration as nullable duration) as nullable number — The days component of a duration, e.g. Duration.Days([Received] - [Expected]).
  duration: A duration, usually the difference of two dates.
Duration.From(value as any) as nullable duration — Converts a value to a duration.
  value: The value to convert.
Int64.From(value as any, optional culture as nullable text, optional roundingMode as nullable number) as nullable number — Converts a value to a whole number.
  value: The value to convert.
  culture: Optional culture.
  roundingMode: How to round.
List.Accumulate(list as list, seed as any, accumulator as function) as any — Walks a list, carrying a running state; returns the final state.
  list: The items to walk through.
  seed: The starting state.
  accumulator: (state, current) => new state.
List.AllTrue(list as list) as logical — TRUE if every item is true.
  list: A list of logical values.
List.AnyTrue(list as list) as logical — TRUE if any item is true.
  list: A list of logical values.
List.Average(list as list, optional precision as nullable number) as any — The average of the numbers in a list.
  list: The numbers.
  precision: Optional precision.
List.Combine(lists as list) as list — Joins several lists into one.
  lists: A list of lists, e.g. {list1, list2}.
List.Contains(list as list, value as any, optional equationCriteria as any) as logical — TRUE if the list contains the value.
  list: The list to search.
  value: The value to find.
  equationCriteria: Optional comparer, e.g. Comparer.OrdinalIgnoreCase.
List.ContainsAll(list as list, values as list, optional equationCriteria as any) as logical — TRUE if the list contains every value.
  list: The list to search.
  values: The values that must all appear.
  equationCriteria: Optional comparer.
List.ContainsAny(list as list, values as list, optional equationCriteria as any) as logical — TRUE if the list contains any of the values.
  list: The list to search.
  values: The values to look for.
  equationCriteria: Optional comparer.
List.Count(list as list) as number — Number of items in a list.
  list: The list.
List.Dates(start as date, count as number, step as duration) as list — A list of dates, e.g. every day of a year.
  start: The first date.
  count: How many dates.
  step: Gap between them, e.g. #duration(1, 0, 0, 0).
List.Difference(list1 as list, list2 as list, optional equationCriteria as any) as list — Items of list1 that aren't in list2.
  list1: The list to keep items from.
  list2: Items to remove.
  equationCriteria: Optional comparer.
List.Distinct(list as list, optional equationCriteria as any) as list — The list without duplicates.
  list: The list.
  equationCriteria: Optional comparer.
List.First(list as list, optional defaultValue as any) as any — The first item.
  list: The list.
  defaultValue: Returned when the list is empty.
List.FirstN(list as list, countOrCondition as any) as any — The first n items, or items while a condition holds.
  list: The list.
  countOrCondition: A number, or a condition such as each _ < 10.
List.Generate(initial as function, condition as function, next as function, optional selector as nullable function) as list — Builds a list by repeating a step while a condition holds (a loop).
  initial: () => the first value, e.g. () => [Month = 0, Balance = 5000].
  condition: each test that keeps the loop going, e.g. each [Balance] > 0.
  next: each step from the previous value to the next one.
  selector: Optional: what to keep from each value.
List.Intersect(lists as list, optional equationCriteria as any) as list — Items that appear in every list.
  lists: A list of lists.
  equationCriteria: Optional comparer.
List.IsEmpty(list as list) as logical — TRUE if the list has no items.
  list: The list.
List.Last(list as list, optional defaultValue as any) as any — The last item.
  list: The list.
  defaultValue: Returned when the list is empty.
List.LastN(list as list, optional countOrCondition as any) as any — The last n items.
  list: The list.
  countOrCondition: A number or condition.
List.MatchesAll(list as list, condition as function) as logical — TRUE if every item meets the condition.
  list: The list.
  condition: each test, e.g. each _ > 0.
List.MatchesAny(list as list, condition as function) as logical — TRUE if any item meets the condition.
  list: The list.
  condition: each test.
List.Max(list as list, optional default as any, optional comparisonCriteria as any, optional includeNulls as nullable logical) as any — The largest item.
  list: The list.
  default: Returned for an empty list.
  comparisonCriteria: Optional comparer.
  includeNulls: Whether nulls count.
List.Median(list as list, optional comparisonCriteria as any) as any — The median item.
  list: The list.
  comparisonCriteria: Optional comparer.
List.Min(list as list, optional default as any, optional comparisonCriteria as any, optional includeNulls as nullable logical) as any — The smallest item.
  list: The list.
  default: Returned for an empty list.
  comparisonCriteria: Optional comparer.
  includeNulls: Whether nulls count.
List.Mode(list as list, optional equationCriteria as any) as any — The most frequent item.
  list: The list.
  equationCriteria: Optional comparer.
List.NonNullCount(list as list) as number — Number of items that aren't null.
  list: The list.
List.Numbers(start as number, count as number, optional increment as nullable number) as list — A list of numbers.
  start: The first number.
  count: How many numbers.
  increment: Step (default 1).
List.PositionOf(list as list, value as any, optional occurrence as nullable number, optional equationCriteria as any) as any — The 0-based position of a value (-1 if missing).
  list: The list to search.
  value: The value to find.
  occurrence: Occurrence.First, Occurrence.Last or Occurrence.All.
  equationCriteria: Optional comparer.
List.Positions(list as list) as list — The list of positions {0, 1, 2, …}.
  list: The list.
List.Range(list as list, offset as number, optional count as nullable number) as list — Items starting at an offset.
  list: The list.
  offset: 0-based start.
  count: How many items.
List.RemoveItems(list1 as list, list2 as list) as list — Removes every item of list2 from list1.
  list1: The list to clean.
  list2: Items to remove.
List.RemoveNulls(list as list) as list — The list without nulls.
  list: The list.
List.Repeat(list as list, count as number) as list — The list repeated count times.
  list: The list.
  count: How many times.
List.Reverse(list as list) as list — The list in reverse order.
  list: The list.
List.Select(list as list, selection as function) as list — Items that meet a condition.
  list: The list.
  selection: each test, e.g. each _ > 0.
List.Skip(list as list, optional countOrCondition as any) as list — The list without its first n items.
  list: The list.
  countOrCondition: How many to skip, or a condition.
List.Sort(list as list, optional comparisonCriteria as any) as list — The list sorted.
  list: The list.
  comparisonCriteria: Order.Descending, or a key function.
List.Sum(list as list, optional precision as nullable number) as any — The sum of the numbers in a list, e.g. List.Sum([Amount]) inside Table.Group.
  list: The numbers.
  precision: Optional precision.
List.Transform(list as list, transform as function) as list — Applies a function to each item.
  list: The list.
  transform: each change, e.g. each _ * 2.
List.TransformMany(list as list, collectionTransform as function, resultTransform as function) as list — Expands each item into many and combines them.
  list: The list.
  collectionTransform: Returns a list for each item.
  resultTransform: (item, child) => result.
List.Union(lists as list, optional equationCriteria as any) as list — All distinct items from several lists.
  lists: A list of lists.
  equationCriteria: Optional comparer.
List.Zip(lists as list) as list — Pairs up items by position: {{a1, b1}, {a2, b2}, …}.
  lists: A list of lists.
Logical.From(value as any) as nullable logical — Converts a value to true/false.
  value: The value to convert.
Logical.FromText(text as nullable text) as nullable logical — Converts "true"/"false" text.
  text: The text.
Number.Abs(number as nullable number) as nullable number — The absolute value.
  number: The number.
Number.From(value as any, optional culture as nullable text) as nullable number — Converts a value (text, logical, date) to a number. Errors if it can't.
  value: The value to convert.
  culture: Optional culture for text.
Number.FromText(text as nullable text, optional culture as nullable text) as nullable number — Parses text into a number.
  text: The text.
  culture: Optional culture.
Number.IntegerDivide(number1 as nullable number, number2 as nullable number, optional precision as nullable number) as nullable number — Whole-number division.
  number1: The number to divide.
  number2: The divisor.
  precision: Optional precision.
Number.IsEven(number as number) as logical — TRUE if the number is even.
  number: The number.
Number.IsNaN(number as number) as logical — TRUE if the value is NaN.
  number: The number.
Number.IsOdd(number as number) as logical — TRUE if the number is odd.
  number: The number.
Number.Mod(number as nullable number, divisor as nullable number, optional precision as nullable number) as nullable number — The remainder after division.
  number: The number.
  divisor: The divisor.
  precision: Optional precision.
Number.Power(number as nullable number, power as nullable number) as nullable number — A number raised to a power.
  number: The base.
  power: The exponent.
Number.Round(number as nullable number, optional digits as nullable number, optional roundingMode as nullable number) as nullable number — Rounds to a number of decimals (banker's rounding by default).
  number: The number.
  digits: Decimal places (default 0).
  roundingMode: e.g. RoundingMode.AwayFromZero.
Number.RoundDown(value as nullable number, optional digits as nullable number) as nullable number — Rounds down.
  value: The number.
  digits: Decimal places.
Number.RoundUp(value as nullable number, optional digits as nullable number) as nullable number — Rounds up.
  value: The number.
  digits: Decimal places.
Number.Sign(number as nullable number) as nullable number — 1, 0 or -1.
  number: The number.
Number.Sqrt(number as nullable number) as nullable number — The square root.
  number: The number.
Number.ToText(number as nullable number, optional format as nullable text, optional culture as nullable text) as nullable text — Formats a number as text.
  number: The number.
  format: e.g. "N2" or "P1".
  culture: Optional culture.
Percentage.From(value as any, optional culture as nullable text) as nullable number — Converts a value such as "25%" to 0.25.
  value: The value.
  culture: Optional culture.
Record.AddField(record as record, fieldName as text, value as any, optional delayed as nullable logical) as record — Adds a field to a record.
  record: The record.
  fieldName: The new field's name.
  value: Its value.
  delayed: Optional lazy evaluation.
Record.Field(record as record, field as text) as any — The value of a field by name.
  record: The record.
  field: The field name.
Record.FieldNames(record as record) as list — The names of a record's fields.
  record: The record.
Record.FieldOrDefault(record as nullable record, field as text, optional defaultValue as any) as any — A field's value, or a default if it doesn't exist.
  record: The record.
  field: The field name.
  defaultValue: Returned when the field is missing.
Record.FieldValues(record as record) as list — The values of a record's fields.
  record: The record.
Record.FromList(list as list, fields as any) as record — Builds a record from values and field names.
  list: The values.
  fields: The field names.
Record.HasFields(record as record, fields as any) as logical — TRUE if the record has the fields.
  record: The record.
  fields: A name or list of names.
Record.RemoveFields(record as record, fields as any, optional missingField as nullable number) as record — The record without some fields.
  record: The record.
  fields: A name or list of names.
  missingField: MissingField.Ignore to skip missing ones.
Record.ToTable(record as record) as table — A two-column table (Name, Value) of a record's fields.
  record: The record.
Splitter.SplitTextByDelimiter(delimiter as text, optional quoteStyle as nullable number) as function — A splitter function for Table.SplitColumn.
  delimiter: Where to split, e.g. "-".
  quoteStyle: How quotes are handled.
Splitter.SplitTextByEachDelimiter(delimiters as list, optional quoteStyle as nullable number, optional startAtEnd as nullable logical) as function — Splits at each delimiter in turn.
  delimiters: The delimiters, in order.
  quoteStyle: How quotes are handled.
  startAtEnd: Start from the right.
Splitter.SplitTextByPositions(positions as list, optional startAtEnd as nullable logical) as function — Splits text at fixed positions.
  positions: 0-based positions.
  startAtEnd: Count from the right.
Table.AddColumn(table as table, newColumnName as text, columnGenerator as function, optional columnType as nullable type) as table — Adds a column computed for each row.
  table: The table to add to (usually the previous step).
  newColumnName: The new column's name, e.g. "Revenue".
  columnGenerator: each expression using the row's fields, e.g. each [Quantity] * [UnitPrice].
  columnType: The column type, e.g. type number.
Table.AddIndexColumn(table as table, newColumnName as text, optional initialValue as nullable number, optional increment as nullable number, optional columnType as nullable type) as table — Adds a running row number.
  table: The table.
  newColumnName: The new column's name, e.g. "Index".
  initialValue: First number (default 0).
  increment: Step (default 1).
  columnType: Optional type.
Table.AggregateTableColumn(table as table, column as text, aggregations as list) as table — Aggregates a nested-table column into new columns.
  table: The table.
  column: The nested-table column.
  aggregations: {{column, aggregation function, new name}, …}.
Table.Buffer(table as table, optional options as nullable record) as table — Loads a table into memory once so later steps don't re-read the source. Stops folding.
  table: The table to buffer.
  options: Optional settings.
Table.Column(table as table, column as text) as list — A column's values as a list.
  table: The table.
  column: The column name.
Table.ColumnCount(table as table) as number — Number of columns.
  table: The table.
Table.ColumnNames(table as table) as list — The column names as a list.
  table: The table.
Table.Combine(tables as list, optional columns as any) as table — Appends tables (stacks their rows).
  tables: A list of tables, e.g. {Sales2023, Sales2024}.
  columns: Optional output columns.
Table.CombineColumns(table as table, sourceColumns as list, combiner as function, column as text) as table — Merges columns into one.
  table: The table.
  sourceColumns: The columns to merge.
  combiner: e.g. Combiner.CombineTextByDelimiter(" ").
  column: The new column's name.
Table.Contains(table as table, row as record, optional equationCriteria as any) as logical — TRUE if a matching row exists.
  table: The table.
  row: A record with the values to match.
  equationCriteria: Optional comparer.
Table.DemoteHeaders(table as table) as table — Moves the column names into the first row.
  table: The table.
Table.Distinct(table as table, optional equationCriteria as any) as table — Removes duplicate rows.
  table: The table.
  equationCriteria: Optional columns to compare.
Table.DuplicateColumn(table as table, columnName as text, newColumnName as text, optional columnType as nullable type) as table — Copies a column.
  table: The table.
  columnName: The column to copy.
  newColumnName: The copy's name.
  columnType: Optional type.
Table.ExpandTableColumn(table as table, column as text, columnNames as list, optional newColumnNames as nullable list) as table — Expands a nested-table column (e.g. after a merge) into columns.
  table: The table with the nested column.
  column: The nested-table column, e.g. "P".
  columnNames: The columns to bring out, e.g. {"Category"}.
  newColumnNames: Optional new names for them.
Table.FillDown(table as table, columns as list) as table — Fills nulls with the value above.
  table: The table.
  columns: The columns to fill.
Table.FillUp(table as table, columns as list) as table — Fills nulls with the value below.
  table: The table.
  columns: The columns to fill.
Table.FirstN(table as table, countOrCondition as any) as table — The first n rows.
  table: The table.
  countOrCondition: A number or a condition.
Table.FromColumns(lists as list, optional columns as any) as table — Builds a table from column lists.
  lists: A list of column lists.
  columns: Column names.
Table.FromList(list as list, optional splitter as nullable function, optional columns as any, optional default as any, optional extraValues as nullable number) as table — Builds a table from a list.
  list: The list.
  splitter: Optional splitter.
  columns: Column names.
  default: Value for missing columns.
  extraValues: What to do with extra values.
Table.FromRecords(records as list, optional columns as any, optional missingField as nullable number) as table — Builds a table from a list of records.
  records: A list of records, e.g. from List.Generate.
  columns: Optional column names.
  missingField: MissingField.UseNull to allow gaps.
Table.FromRows(rows as list, optional columns as any) as table — Builds a table from a list of row lists.
  rows: A list of rows.
  columns: Column names.
Table.Group(table as table, key as any, aggregatedColumns as list, optional groupKind as nullable number, optional comparer as nullable function) as table — Groups rows and aggregates each group.
  table: The table to group.
  key: The column(s) to group by, e.g. {"Category"}.
  aggregatedColumns: {{"New name", each List.Sum([Amount]), type number}, …}.
  groupKind: GroupKind.Local for consecutive groups.
  comparer: Optional comparer.
Table.IsEmpty(table as table) as logical — TRUE if the table has no rows.
  table: The table.
Table.Join(table1 as table, key1 as any, table2 as table, key2 as any, optional joinKind as nullable number, optional joinAlgorithm as nullable number, optional keyEqualityComparers as nullable list) as table — Joins two tables into flat columns (column names must not clash).
  table1: The left table.
  key1: Left key column(s).
  table2: The right table.
  key2: Right key column(s).
  joinKind: JoinKind.Inner (default), LeftOuter…
  joinAlgorithm: Optional algorithm.
  keyEqualityComparers: Optional comparers.
Table.LastN(table as table, countOrCondition as any) as table — The last n rows.
  table: The table.
  countOrCondition: A number or a condition.
Table.MatchesAnyRows(table as table, condition as function) as logical — TRUE if any row meets the condition.
  table: The table.
  condition: each test.
Table.Max(table as table, comparisonCriteria as any, optional default as any) as any — The row with the largest value.
  table: The table.
  comparisonCriteria: The column to compare.
  default: Returned for an empty table.
Table.Min(table as table, comparisonCriteria as any, optional default as any) as any — The row with the smallest value.
  table: The table.
  comparisonCriteria: The column to compare.
  default: Returned for an empty table.
Table.NestedJoin(table1 as table, key1 as any, table2 as any, key2 as any, newColumnName as text, optional joinKind as nullable number, optional keyEqualityComparers as nullable list) as table — Merges queries: adds the matching rows of table2 as a nested-table column.
  table1: The left table (usually the previous step).
  key1: Left key column(s), e.g. {"ProductKey"}.
  table2: The right table.
  key2: Right key column(s).
  newColumnName: Name of the nested column, e.g. "P".
  joinKind: JoinKind.LeftOuter, Inner, LeftAnti…
  keyEqualityComparers: Optional comparers.
Table.Pivot(table as table, pivotValues as list, attributeColumn as text, valueColumn as text, optional aggregationFunction as nullable function) as table — Turns the values of one column into new columns.
  table: The table.
  pivotValues: The values that become columns, e.g. List.Distinct(t[Activity]).
  attributeColumn: The column holding those values.
  valueColumn: The column whose values fill the new columns.
  aggregationFunction: e.g. List.Sum when several rows meet.
Table.PromoteHeaders(table as table, optional options as nullable record) as table — Uses the first row as column names.
  table: The table.
  options: [PromoteAllScalars = true].
Table.Range(table as table, offset as number, optional count as nullable number) as table — Rows starting at an offset.
  table: The table.
  offset: 0-based start.
  count: How many rows.
Table.RemoveColumns(table as table, columns as any, optional missingField as nullable number) as table — Removes columns.
  table: The table.
  columns: A name or list of names.
  missingField: MissingField.Ignore to skip missing ones.
Table.RemoveFirstN(table as table, optional countOrCondition as any) as table — Removes the first n rows.
  table: The table.
  countOrCondition: A number or condition.
Table.RemoveLastN(table as table, optional countOrCondition as any) as table — Removes the last n rows.
  table: The table.
  countOrCondition: A number or condition.
Table.RemoveRowsWithErrors(table as table, optional columns as nullable list) as table — Drops rows that have an error in the given columns.
  table: The table.
  columns: Columns to check (all if left out).
Table.RenameColumns(table as table, renames as list, optional missingField as nullable number) as table — Renames columns.
  table: The table.
  renames: {{"Old", "New"}, …}.
  missingField: MissingField.Ignore to skip missing ones.
Table.ReorderColumns(table as table, columnOrder as list, optional missingField as nullable number) as table — Puts columns in a new order.
  table: The table.
  columnOrder: The columns in the order you want.
  missingField: MissingField.Ignore.
Table.ReplaceErrorValues(table as table, errorReplacement as list) as table — Replaces error cells with a value.
  table: The table.
  errorReplacement: {{"Column", replacement}, …}.
Table.ReplaceValue(table as table, oldValue as any, newValue as any, replacer as function, columnsToSearch as list) as table — Replaces values in columns.
  table: The table.
  oldValue: The value to replace.
  newValue: The replacement.
  replacer: Replacer.ReplaceText (part of text) or Replacer.ReplaceValue (whole value).
  columnsToSearch: The columns to change.
Table.RowCount(table as table) as number — Number of rows.
  table: The table.
Table.SelectColumns(table as table, columns as any, optional missingField as nullable number) as table — Keeps only the listed columns, in that order.
  table: The table.
  columns: A name or list of names.
  missingField: MissingField.Ignore.
Table.SelectRows(table as table, condition as function) as table — Keeps the rows that meet a condition (filtering).
  table: The table to filter.
  condition: each test on the row, e.g. each [Amount] > 0.
Table.SelectRowsWithErrors(table as table, optional columns as nullable list) as table — Keeps only rows with an error in the given columns.
  table: The table.
  columns: Columns to check (all if left out).
Table.Skip(table as table, optional countOrCondition as any) as table — Skips the first n rows.
  table: The table.
  countOrCondition: A number or condition.
Table.Sort(table as table, comparisonCriteria as any) as table — Sorts rows.
  table: The table.
  comparisonCriteria: {{"Column", Order.Descending}, …}.
Table.SplitColumn(table as table, sourceColumn as text, splitter as function, optional columnNamesOrNumber as any, optional default as any, optional extraColumns as any) as table — Splits one column into several.
  table: The table.
  sourceColumn: The column to split.
  splitter: e.g. Splitter.SplitTextByDelimiter("-").
  columnNamesOrNumber: New column names or how many.
  default: Value for missing parts.
  extraColumns: What to do with extra parts.
Table.ToRecords(table as table) as list — The rows as a list of records.
  table: The table.
Table.ToRows(table as table) as list — The rows as a list of lists.
  table: The table.
Table.TransformColumnTypes(table as table, typeTransformations as list, optional culture as nullable text) as table — Changes column types; cells that can't convert become errors.
  table: The table.
  typeTransformations: {{"Column", type number}, …}.
  culture: Optional culture for parsing text.
Table.TransformColumns(table as table, transformOperations as list, optional defaultTransformation as nullable function, optional missingField as nullable number) as table — Applies a function to each value of columns.
  table: The table.
  transformOperations: {{"Column", Text.Trim, type text}, …}.
  defaultTransformation: Applied to columns not listed.
  missingField: MissingField.Ignore.
Table.TransformRows(table as table, transform as function) as list — Applies a function to each row (record) and returns a list.
  table: The table.
  transform: each change on the row record.
Table.Unpivot(table as table, pivotColumns as list, attributeColumn as text, valueColumn as text) as table — Turns the listed columns into attribute/value rows.
  table: The table.
  pivotColumns: The columns to unpivot.
  attributeColumn: Name for the column holding the old column names.
  valueColumn: Name for the column holding the values.
Table.UnpivotOtherColumns(table as table, pivotColumns as list, attributeColumn as text, valueColumn as text) as table — Unpivots every column except the listed ones (robust when new columns appear).
  table: The table.
  pivotColumns: The columns to keep as they are.
  attributeColumn: Name for the column holding the old column names.
  valueColumn: Name for the column holding the values.
Text.AfterDelimiter(text as nullable text, delimiter as text, optional index as any) as any — The text after a delimiter.
  text: The text.
  delimiter: The delimiter.
  index: Which occurrence (0-based).
Text.BeforeDelimiter(text as nullable text, delimiter as text, optional index as any) as any — The text before a delimiter.
  text: The text.
  delimiter: The delimiter.
  index: Which occurrence (0-based).
Text.BetweenDelimiters(text as nullable text, startDelimiter as text, endDelimiter as text, optional startIndex as any, optional endIndex as any) as any — The text between two delimiters.
  text: The text.
  startDelimiter: Where the part starts.
  endDelimiter: Where it ends.
  startIndex: Which start occurrence.
  endIndex: Which end occurrence.
Text.Clean(text as nullable text) as nullable text — Removes control characters.
  text: The text.
Text.Combine(texts as list, optional separator as nullable text) as text — Joins a list of texts.
  texts: The texts, e.g. {[First], [Last]}.
  separator: Text between them, e.g. " ".
Text.Contains(text as nullable text, substring as text, optional comparer as nullable function) as nullable logical — TRUE if the text contains the substring.
  text: The text to search.
  substring: The text to find.
  comparer: Comparer.OrdinalIgnoreCase to ignore case.
Text.End(text as nullable text, count as number) as nullable text — The last characters.
  text: The text.
  count: How many characters.
Text.EndsWith(text as nullable text, substring as text, optional comparer as nullable function) as nullable logical — TRUE if the text ends with the substring.
  text: The text.
  substring: The ending to check.
  comparer: Optional comparer.
Text.Format(formatString as text, arguments as any, optional culture as nullable text) as text — Fills #{0}, #{1}… placeholders.
  formatString: e.g. "#{0} units".
  arguments: A list or record of values.
  culture: Optional culture.
Text.From(value as any, optional culture as nullable text) as nullable text — Converts a value to text.
  value: The value.
  culture: Optional culture.
Text.Insert(text as nullable text, offset as number, newText as text) as nullable text — Inserts text at a position.
  text: The text.
  offset: 0-based position.
  newText: The text to insert.
Text.Length(text as nullable text) as nullable number — Number of characters.
  text: The text.
Text.Lower(text as nullable text, optional culture as nullable text) as nullable text — Lower case.
  text: The text.
  culture: Optional culture.
Text.Middle(text as nullable text, start as number, optional count as nullable number) as nullable text — Characters from the middle.
  text: The text.
  start: 0-based start.
  count: How many characters.
Text.PadEnd(text as nullable text, count as number, optional character as nullable text) as nullable text — Pads on the right to a length.
  text: The text.
  count: The target length.
  character: The padding character (default space).
Text.PadStart(text as nullable text, count as number, optional character as nullable text) as nullable text — Pads on the left, e.g. Text.PadStart("7", 3, "0") is "007".
  text: The text.
  count: The target length.
  character: The padding character (default space).
Text.PositionOf(text as text, substring as text, optional occurrence as nullable number, optional comparer as nullable function) as any — 0-based position of a substring (-1 if missing).
  text: The text.
  substring: The text to find.
  occurrence: Occurrence.First, Last or All.
  comparer: Optional comparer.
Text.Proper(text as nullable text, optional culture as nullable text) as nullable text — Capitalises Each Word.
  text: The text.
  culture: Optional culture.
Text.Range(text as nullable text, offset as number, optional count as nullable number) as nullable text — Characters from an offset (errors if out of range).
  text: The text.
  offset: 0-based start.
  count: How many characters.
Text.Remove(text as nullable text, removeChars as any) as nullable text — Removes characters, e.g. Text.Remove([Amount], ",").
  text: The text.
  removeChars: A character or list of characters.
Text.Repeat(text as nullable text, count as number) as nullable text — The text repeated.
  text: The text.
  count: How many times.
Text.Replace(text as nullable text, old as text, new as text) as nullable text — Replaces every occurrence of old with new.
  text: The text.
  old: The text to replace.
  new: The replacement.
Text.Reverse(text as nullable text) as nullable text — The text reversed.
  text: The text.
Text.Select(text as nullable text, selectChars as any) as nullable text — Keeps only the given characters.
  text: The text.
  selectChars: A character, list or range such as {"0".."9"}.
Text.Split(text as text, separator as text) as list — Splits text into a list.
  text: The text.
  separator: Where to split.
Text.Start(text as nullable text, count as number) as nullable text — The first characters.
  text: The text.
  count: How many characters.
Text.StartsWith(text as nullable text, substring as text, optional comparer as nullable function) as nullable logical — TRUE if the text starts with the substring.
  text: The text.
  substring: The start to check.
  comparer: Optional comparer.
Text.ToList(text as text) as list — The characters as a list.
  text: The text.
Text.Trim(text as nullable text, optional trim as any) as nullable text — Removes leading and trailing spaces.
  text: The text.
  trim: Optional characters to remove instead of spaces.
Text.TrimEnd(text as nullable text, optional trim as any) as nullable text — Removes trailing spaces.
  text: The text.
  trim: Optional characters to remove.
Text.TrimStart(text as nullable text, optional trim as any) as nullable text — Removes leading spaces.
  text: The text.
  trim: Optional characters to remove.
Text.Upper(text as nullable text, optional culture as nullable text) as nullable text — Upper case.
  text: The text.
  culture: Optional culture.
Value.Compare(value1 as any, value2 as any, optional precision as nullable number) as number — -1, 0 or 1 comparing two values.
  value1: The first value.
  value2: The second value.
  precision: Optional precision.
Value.Equals(value1 as any, value2 as any, optional precision as nullable number) as logical — TRUE if two values are equal.
  value1: The first value.
  value2: The second value.
  precision: Optional precision.
Value.Is(value as any, type as type) as logical — TRUE if the value is of the type, e.g. Value.Is(x, type text).
  value: The value.
  type: e.g. type text, type number.
Value.Type(value as any) as type — The type of a value.
  value: The value.
`;
