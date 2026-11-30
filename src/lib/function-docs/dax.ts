export const DAX_DOCS = `
SUM(column) — Adds up all the numbers in a column.
  column: The column with the numbers to add.
AVERAGE(column) — Returns the average (arithmetic mean) of the numbers in a column.
  column: The column with the numbers to average.
MIN(columnOrExpression, [expression2]) — Smallest value in a column, or the smaller of two values.
  columnOrExpression: A column, or the first of two values to compare.
  expression2: Optional second value to compare with.
MAX(columnOrExpression, [expression2]) — Largest value in a column, or the larger of two values.
  columnOrExpression: A column, or the first of two values to compare.
  expression2: Optional second value to compare with.
COUNT(column) — Counts the non-blank numbers or dates in a column.
  column: The column to count.
COUNTA(column) — Counts the non-blank values in a column, of any type.
  column: The column to count.
COUNTROWS([table]) — Counts the rows in a table (blank if there are none).
  table: The table whose rows to count. Usually a table name or a FILTER(…).
COUNTBLANK(column) — Counts the blank cells in a column.
  column: The column to check for blanks.
DISTINCTCOUNT(column) — Counts the distinct values in a column.
  column: The column whose distinct values to count.
SUMX(table, expression) — Evaluates an expression for each row of a table and adds up the results.
  table: The table to iterate, row by row.
  expression: Evaluated in each row's context, e.g. Sales[Quantity] * Sales[UnitPrice].
AVERAGEX(table, expression) — Evaluates an expression for each row of a table and averages the results.
  table: The table to iterate, row by row.
  expression: Evaluated in each row's context.
MINX(table, expression) — Smallest result of an expression evaluated for each row of a table.
  table: The table to iterate.
  expression: Evaluated in each row's context.
MAXX(table, expression) — Largest result of an expression evaluated for each row of a table.
  table: The table to iterate.
  expression: Evaluated in each row's context.
COUNTX(table, expression) — Counts the rows where the expression isn't blank.
  table: The table to iterate.
  expression: Evaluated in each row's context; blanks aren't counted.
CONCATENATEX(table, expression, [delimiter], [orderBy_expression], [order]) — Joins the results of an expression for each row into one text.
  table: The table to iterate.
  expression: The text to produce for each row.
  delimiter: Text between items, e.g. ", ".
  orderBy_expression: Sort the items by this expression.
  order: ASC or DESC.
RANKX(table, expression, [value], [order], [ties]) — Ranks the current value of an expression among the values for each row of a table.
  table: The list to rank against, e.g. ALL(Product[Product]) or ALLSELECTED(…).
  expression: The value to rank, usually a measure such as [Total Sales].
  value: Optional value to rank instead of the current one.
  order: DESC (default, biggest = 1) or ASC.
  ties: SKIP (default) or DENSE.
CALCULATE(expression, [filter1], ...) — Evaluates an expression in a filter context changed by the filters.
  expression: The value to calculate, usually a measure.
  filter1: A boolean filter (Product[Color] = "Red"), a table filter, or a modifier such as ALL, REMOVEFILTERS, KEEPFILTERS, USERELATIONSHIP or CROSSFILTER.
CALCULATETABLE(table, [filter1], ...) — Evaluates a table expression in a filter context changed by the filters.
  table: The table expression to evaluate.
  filter1: A boolean filter, table filter or modifier.
FILTER(table, condition) — Returns the rows of a table where the condition is TRUE.
  table: The table to filter, row by row.
  condition: A TRUE/FALSE expression evaluated for each row.
ALL([tableOrColumn], [column2], ...) — Returns all rows of a table, or all values of columns, ignoring filters. As a CALCULATE filter, removes those filters.
  tableOrColumn: A table, or a column whose filters to ignore.
  column2: More columns of the same table.
ALLEXCEPT(table, column1, ...) — Removes all filters from a table except those on the listed columns.
  table: The table whose filters to remove.
  column1: A column whose filter to keep.
ALLSELECTED([tableOrColumn], [column2], ...) — Ignores filters from inside the visual (rows, columns) but keeps outside filters such as slicers.
  tableOrColumn: A table or column.
  column2: More columns of the same table.
REMOVEFILTERS([tableOrColumn], [column2], ...) — Clears filters from tables or columns. Only valid as a CALCULATE modifier.
  tableOrColumn: A table or column whose filters to clear.
  column2: More columns.
KEEPFILTERS(expression) — Makes a CALCULATE filter intersect with existing filters instead of replacing them.
  expression: A filter expression, e.g. Product[Color] = "Red".
VALUES(tableOrColumn) — Distinct values of a column (including a blank row if relationships don't match), or the rows of a table, in the current filter context.
  tableOrColumn: A column or a table.
DISTINCT(column) — Distinct values of a column in the current filter context.
  column: The column whose distinct values to return.
RELATED(column) — Returns a value from the one side of a relationship, for the current row.
  column: A column in the related (one-side) table, e.g. Product[UnitCost].
RELATEDTABLE(table) — Returns the rows of a related (many-side) table for the current row.
  table: The many-side table, e.g. Sales.
USERELATIONSHIP(column1, column2) — Uses an inactive relationship for this CALCULATE.
  column1: One end of the inactive relationship, e.g. Sales[ShipDate].
  column2: The other end, e.g. 'Date'[Date].
CROSSFILTER(column1, column2, direction) — Changes a relationship's filter direction for this CALCULATE.
  column1: One end of the relationship.
  column2: The other end.
  direction: BOTH (two-way), NONE (ignore the relationship) or ONEWAY.
TREATAS(table, column1, ...) — Applies the values of a table as filters on unrelated columns (a virtual relationship).
  table: The values to apply, e.g. VALUES(Product[Category]) or {2024}.
  column1: The column to filter with them, e.g. Targets[Category].
LOOKUPVALUE(result_column, search_column1, search_value1, ...) — Returns the value in result_column for the row where the search columns match.
  result_column: The column to return.
  search_column1: A column to search.
  search_value1: The value to find in it.
EARLIER(column, [number]) — Value of a column in an outer row context (older pattern; use variables instead).
  column: The column to read.
  number: How many row contexts out (default 1).
SELECTEDVALUE(column, [alternateResult]) — The column's value when exactly one is visible; otherwise blank or the alternate result.
  column: The column to read.
  alternateResult: Returned when there's none or more than one value.
HASONEVALUE(column) — TRUE when exactly one distinct value of the column is visible.
  column: The column to check.
ISFILTERED(tableOrColumn) — TRUE when the column (or table) is filtered directly.
  tableOrColumn: The column or table to check.
ISCROSSFILTERED(tableOrColumn) — TRUE when the column or table is filtered directly or through relationships.
  tableOrColumn: The column or table to check.
ISINSCOPE(column) — TRUE when the visual is grouping by this column at the current level (not a subtotal or total).
  column: A column on the visual's rows or columns, e.g. Product[Product].
ADDCOLUMNS(table, name1, expression1, ...) — Adds calculated columns to a table.
  table: The table to extend.
  name1: The new column's name in quotes.
  expression1: The value for each row.
SELECTCOLUMNS(table, name1, expression1, ...) — Returns a table with only the columns you name and calculate.
  table: The source table.
  name1: The output column's name in quotes.
  expression1: The value for each row.
SUMMARIZE(table, groupBy_column1, ...) — Groups a table by columns (add measures with ADDCOLUMNS rather than inside SUMMARIZE).
  table: The table to group.
  groupBy_column1: A column to group by.
SUMMARIZECOLUMNS(groupBy_column1, ..., [filterTable], [name, expression], ...) — Groups by columns, applies filter tables, and adds named measures. The function visuals use.
  groupBy_column1: A column to group by, e.g. Product[Category].
  filterTable: A table used as a filter, e.g. TREATAS({2024}, 'Date'[Year]).
  name: A name in quotes followed by the expression to calculate.
TOPN(n, table, orderBy_expression, [order], ...) — Returns the top n rows of a table by an expression.
  n: How many rows to return.
  table: The table to take rows from.
  orderBy_expression: Rank rows by this, e.g. [Total Sales].
  order: DESC (default) or ASC.
CROSSJOIN(table1, table2, ...) — Every combination of the rows of the tables.
  table1: The first table.
  table2: The next table.
UNION(table1, table2, ...) — Stacks tables with the same number of columns.
  table1: The first table.
  table2: The next table.
INTERSECT(table1, table2) — Rows of table1 that also appear in table2.
  table1: The left table.
  table2: The table to match against.
EXCEPT(table1, table2) — Rows of table1 that don't appear in table2.
  table1: The left table.
  table2: The rows to remove.
ROW(name1, expression1, ...) — Returns a single-row table with the named values.
  name1: The column name in quotes.
  expression1: Its value.
GENERATESERIES(start, end, [increment]) — A one-column table of numbers from start to end.
  start: First value.
  end: Last value.
  increment: Step (default 1).
CALENDAR(startDate, endDate) — A table with one row per date from start to end, in a column named Date.
  startDate: The first date.
  endDate: The last date.
DATESYTD(dates, [year_end_date]) — Dates from the start of the year to the last date in context.
  dates: The date column of your date table, e.g. 'Date'[Date].
  year_end_date: Optional fiscal year end, e.g. "6/30".
DATESQTD(dates) — Dates from the start of the quarter to the last date in context.
  dates: The date column of your date table.
DATESMTD(dates) — Dates from the start of the month to the last date in context.
  dates: The date column of your date table.
TOTALYTD(expression, dates, [filter], [year_end_date]) — Year-to-date value of an expression.
  expression: The value to accumulate, e.g. [Total Sales].
  dates: The date column of your date table.
  filter: Optional extra filter.
  year_end_date: Optional fiscal year end.
TOTALQTD(expression, dates, [filter]) — Quarter-to-date value of an expression.
  expression: The value to accumulate.
  dates: The date column of your date table.
  filter: Optional extra filter.
TOTALMTD(expression, dates, [filter]) — Month-to-date value of an expression.
  expression: The value to accumulate.
  dates: The date column of your date table.
  filter: Optional extra filter.
SAMEPERIODLASTYEAR(dates) — The same dates shifted back one year.
  dates: The date column of your date table, e.g. 'Date'[Date].
DATEADD(dates, number_of_intervals, interval) — Dates shifted by a number of days, months, quarters or years.
  dates: The date column of your date table.
  number_of_intervals: How far to shift; negative goes back.
  interval: DAY, MONTH, QUARTER or YEAR.
PARALLELPERIOD(dates, number_of_intervals, interval) — The whole month, quarter or year shifted from the current one.
  dates: The date column of your date table.
  number_of_intervals: How far to shift; negative goes back.
  interval: MONTH, QUARTER or YEAR.
PREVIOUSMONTH(dates) — All dates in the month before the first date in context.
  dates: The date column of your date table.
PREVIOUSQUARTER(dates) — All dates in the quarter before the first date in context.
  dates: The date column of your date table.
PREVIOUSYEAR(dates) — All dates in the year before the first date in context.
  dates: The date column of your date table.
NEXTMONTH(dates) — All dates in the month after the last date in context.
  dates: The date column of your date table.
DATESINPERIOD(dates, start_date, number_of_intervals, interval) — Dates in a period starting at start_date, e.g. the last 3 months.
  dates: The date column of your date table.
  start_date: Where the period starts, e.g. MAX('Date'[Date]).
  number_of_intervals: Length of the period; negative goes back.
  interval: DAY, MONTH, QUARTER or YEAR.
DATESBETWEEN(dates, start_date, end_date) — Dates from start_date to end_date, inclusive.
  dates: The date column of your date table.
  start_date: The first date (BLANK means the earliest).
  end_date: The last date (BLANK means the latest).
FIRSTDATE(dates) — The first date in the current context, as a one-row table.
  dates: The date column.
LASTDATE(dates) — The last date in the current context, as a one-row table.
  dates: The date column.
STARTOFMONTH(dates) — The first date of the month in context.
  dates: The date column of your date table.
ENDOFMONTH(dates) — The last date of the month in context.
  dates: The date column of your date table.
STARTOFQUARTER(dates) — The first date of the quarter in context.
  dates: The date column of your date table.
ENDOFQUARTER(dates) — The last date of the quarter in context.
  dates: The date column of your date table.
STARTOFYEAR(dates) — The first date of the year in context.
  dates: The date column of your date table.
ENDOFYEAR(dates) — The last date of the year in context.
  dates: The date column of your date table.
CLOSINGBALANCEMONTH(expression, dates, [filter]) — Value of an expression on the last date of the month (for stock and balances).
  expression: The balance to read, e.g. [Stock Units].
  dates: The date column of your date table.
  filter: Optional extra filter.
CLOSINGBALANCEQUARTER(expression, dates, [filter]) — Value of an expression on the last date of the quarter.
  expression: The balance to read.
  dates: The date column of your date table.
  filter: Optional extra filter.
CLOSINGBALANCEYEAR(expression, dates, [filter]) — Value of an expression on the last date of the year.
  expression: The balance to read.
  dates: The date column of your date table.
  filter: Optional extra filter.
OPENINGBALANCEMONTH(expression, dates, [filter]) — Value of an expression at the end of the previous month.
  expression: The balance to read.
  dates: The date column of your date table.
  filter: Optional extra filter.
OPENINGBALANCEQUARTER(expression, dates, [filter]) — Value of an expression at the end of the previous quarter.
  expression: The balance to read.
  dates: The date column of your date table.
  filter: Optional extra filter.
OPENINGBALANCEYEAR(expression, dates, [filter]) — Value of an expression at the end of the previous year.
  expression: The balance to read.
  dates: The date column of your date table.
  filter: Optional extra filter.
LASTNONBLANK(column, expression) — The last value of a column for which the expression isn't blank.
  column: Usually 'Date'[Date].
  expression: The value that must be non-blank, e.g. [Stock Units].
FIRSTNONBLANK(column, expression) — The first value of a column for which the expression isn't blank.
  column: Usually 'Date'[Date].
  expression: The value that must be non-blank.
LASTNONBLANKVALUE(column, expression) — The expression's value at the last column value where it isn't blank.
  column: Usually 'Date'[Date].
  expression: The value to return.
IF(logical_test, value_if_true, [value_if_false]) — Returns one value if the test is TRUE, another if it's FALSE.
  logical_test: A TRUE/FALSE expression.
  value_if_true: Returned when the test is TRUE.
  value_if_false: Returned when FALSE (BLANK if left out).
IFERROR(value, value_if_error) — Returns value_if_error if the value raises an error.
  value: The expression to try.
  value_if_error: The fallback.
SWITCH(expression, value1, result1, ..., [else]) — Returns the result for the first value that matches. Use SWITCH(TRUE(), test1, result1, …) for ranges.
  expression: The value to compare, or TRUE() to test conditions.
  value1: A value (or condition) to match.
  result1: Returned when it matches.
  else: Returned when nothing matches.
AND(logical1, logical2) — TRUE when both are TRUE (same as &&).
  logical1: First condition.
  logical2: Second condition.
OR(logical1, logical2) — TRUE when either is TRUE (same as ||).
  logical1: First condition.
  logical2: Second condition.
NOT(logical) — Reverses TRUE and FALSE.
  logical: The condition to reverse.
TRUE() — The logical value TRUE.
FALSE() — The logical value FALSE.
BLANK() — A blank (empty) value.
ISBLANK(value) — TRUE when the value is blank.
  value: The value to test.
COALESCE(expression1, expression2, ...) — The first value that isn't blank.
  expression1: The first value to try.
  expression2: The next value to try.
DIVIDE(numerator, denominator, [alternateResult]) — Safe division: returns BLANK (or the alternate) instead of an error when dividing by zero.
  numerator: The value to divide.
  denominator: The value to divide by.
  alternateResult: Returned when the denominator is 0 or blank.
ROUND(number, num_digits) — Rounds a number to the given decimal places.
  number: The number to round.
  num_digits: Decimal places; negative rounds to tens, hundreds…
ROUNDUP(number, num_digits) — Rounds away from zero.
  number: The number to round.
  num_digits: Decimal places.
ROUNDDOWN(number, num_digits) — Rounds towards zero.
  number: The number to round.
  num_digits: Decimal places.
INT(number) — Rounds down to the nearest whole number.
  number: The number to round.
ABS(number) — The absolute value (no sign).
  number: The number.
MOD(number, divisor) — The remainder after division.
  number: The number to divide.
  divisor: The number to divide by.
POWER(number, power) — A number raised to a power.
  number: The base.
  power: The exponent.
SQRT(number) — The square root.
  number: The number.
VALUE(text) — Converts text that looks like a number into a number.
  text: The text to convert.
FORMAT(value, format_string) — Formats a value as text, e.g. FORMAT([Sales], "#,0") or FORMAT('Date'[Date], "mmm yyyy").
  value: The number or date to format.
  format_string: A format such as "#,0.00", "0%" or "yyyy-mm".
LEFT(text, [num_chars]) — The first characters of a text.
  text: The text.
  num_chars: How many characters (default 1).
RIGHT(text, [num_chars]) — The last characters of a text.
  text: The text.
  num_chars: How many characters (default 1).
MID(text, start_num, num_chars) — Characters from the middle of a text.
  text: The text.
  start_num: Position of the first character (1-based).
  num_chars: How many characters.
LEN(text) — Number of characters in a text.
  text: The text.
UPPER(text) — Converts text to upper case.
  text: The text.
LOWER(text) — Converts text to lower case.
  text: The text.
TRIM(text) — Removes extra spaces.
  text: The text.
SUBSTITUTE(text, old_text, new_text, [instance_num]) — Replaces occurrences of old_text with new_text.
  text: The text to change.
  old_text: The text to replace.
  new_text: The replacement.
  instance_num: Replace only this occurrence.
SEARCH(find_text, within_text, [start_num], [NotFoundValue]) — Position of find_text in within_text (not case-sensitive).
  find_text: The text to look for.
  within_text: The text to search in.
  start_num: Where to start (default 1).
  NotFoundValue: Returned when not found (otherwise an error).
FIND(find_text, within_text, [start_num], [NotFoundValue]) — Position of find_text in within_text (case-sensitive).
  find_text: The text to look for.
  within_text: The text to search in.
  start_num: Where to start (default 1).
  NotFoundValue: Returned when not found.
CONTAINSSTRING(within_text, find_text) — TRUE if find_text appears in within_text (not case-sensitive).
  within_text: The text to search in.
  find_text: The text to look for.
DATE(year, month, day) — Builds a date.
  year: The year, e.g. 2024.
  month: 1–12.
  day: 1–31.
YEAR(date) — The year of a date.
  date: A date.
MONTH(date) — The month (1–12) of a date.
  date: A date.
DAY(date) — The day of the month of a date.
  date: A date.
QUARTER(date) — The quarter (1–4) of a date.
  date: A date.
WEEKDAY(date, [return_type]) — Day of the week as a number.
  date: A date.
  return_type: 1 = Sunday is 1 (default), 2 = Monday is 1.
EOMONTH(start_date, months) — The last day of the month, a number of months away.
  start_date: The starting date.
  months: Months to move; 0 for the same month.
EDATE(start_date, months) — The same day a number of months away.
  start_date: The starting date.
  months: Months to move.
DATEDIFF(date1, date2, interval) — The number of interval boundaries between two dates.
  date1: The start date.
  date2: The end date.
  interval: DAY, WEEK, MONTH, QUARTER or YEAR.
TODAY() — Today's date.
OFFSET(delta, [relation], [orderBy], [blanks], [partitionBy]) — A row a fixed number of positions away from the current row, e.g. the previous month.
  delta: Rows to move: -1 is the previous row, 1 the next.
  relation: The rows to move through, usually ALLSELECTED('Date'[YearMonth]).
  orderBy: ORDERBY(column, [ASC|DESC]) — how the rows are sorted.
  blanks: How blanks sort (KEEP / FIRST / LAST).
  partitionBy: PARTITIONBY(column) — restart the list for each value, e.g. each year.
WINDOW(from, from_type, to, to_type, [relation], [orderBy], [blanks], [partitionBy]) — A range of rows around the current row, e.g. the last three months.
  from: Start of the window (-2 = two rows back, or 1 with ABS = the first row).
  from_type: REL (relative to the current row) or ABS (absolute position).
  to: End of the window (0 = the current row).
  to_type: REL or ABS.
  relation: The rows to look across, usually ALLSELECTED(column).
  orderBy: ORDERBY(column, [ASC|DESC]).
  blanks: How blanks sort.
  partitionBy: PARTITIONBY(column) — restart for each value.
INDEX(position, [relation], [orderBy], [blanks], [partitionBy]) — The row at an absolute position, e.g. the first or last month.
  position: 1 is the first row, -1 the last.
  relation: The rows to choose from, usually ALLSELECTED(column).
  orderBy: ORDERBY(column, [ASC|DESC]).
  blanks: How blanks sort.
  partitionBy: PARTITIONBY(column).
ORDERBY(expression1, [direction1], ...) — How OFFSET, WINDOW and INDEX sort their rows.
  expression1: A column or expression to sort by.
  direction1: ASC (default) or DESC.
PARTITIONBY(column1, ...) — Splits the rows into groups for OFFSET, WINDOW and INDEX; each group is its own list.
  column1: A column to partition by, e.g. 'Date'[Year].
RUNNINGSUM(column, [axis], [reset]) — Visual calculation: running total along the visual's rows.
  column: A field on the visual, e.g. [Total Sales].
  axis: ROWS (default) or COLUMNS.
  reset: HIGHESTPARENT, LOWESTPARENT or NONE — where the total restarts.
MOVINGAVERAGE(column, windowSize, [includeCurrent], [axis], [reset]) — Visual calculation: average over a window of rows.
  column: A field on the visual.
  windowSize: How many rows to average, e.g. 3.
  includeCurrent: TRUE (default) to include the current row.
  axis: ROWS or COLUMNS.
  reset: HIGHESTPARENT, LOWESTPARENT or NONE.
PREVIOUS(column, [steps], [axis], [reset]) — Visual calculation: the value from an earlier row.
  column: A field on the visual.
  steps: How many rows back (default 1).
  axis: ROWS or COLUMNS.
  reset: HIGHESTPARENT, LOWESTPARENT or NONE.
NEXT(column, [steps], [axis], [reset]) — Visual calculation: the value from a later row.
  column: A field on the visual.
  steps: How many rows ahead (default 1).
  axis: ROWS or COLUMNS.
  reset: HIGHESTPARENT, LOWESTPARENT or NONE.
FIRST(column, [axis], [reset]) — Visual calculation: the value on the first row.
  column: A field on the visual.
  axis: ROWS or COLUMNS.
  reset: HIGHESTPARENT, LOWESTPARENT or NONE.
LAST(column, [axis], [reset]) — Visual calculation: the value on the last row.
  column: A field on the visual.
  axis: ROWS or COLUMNS.
  reset: HIGHESTPARENT, LOWESTPARENT or NONE.
COLLAPSE(expression, [axis], [N]) — Visual calculation: the expression one (or N) levels up the hierarchy, e.g. the year subtotal for a month.
  expression: The value to read at the parent level, e.g. [Total Sales].
  axis: ROWS or COLUMNS.
  N: How many levels up (default 1).
COLLAPSEALL(expression, axis) — Visual calculation: the expression at the grand-total level.
  expression: The value to read at the total, e.g. [Total Sales].
  axis: ROWS or COLUMNS.
ISATLEVEL(column) — Visual calculation: TRUE when the current row is at or below this field's level.
  column: A field on the visual's rows.
INFO.VIEW.RELATIONSHIPS() — DAX query view: one row per relationship in the model (from/to tables and columns, active, direction).
SAMPLE(n, table, orderBy_expression, [order]) — A sample of n rows from a table.
  n: How many rows.
  table: The source table.
  orderBy_expression: How to order before sampling.
  order: ASC or DESC.
`;
