export const SQL_DOCS = `
COUNT(expression) — Counts rows (COUNT(*)) or non-null values; COUNT(DISTINCT col) counts distinct values.
  expression: *, a column, or DISTINCT column.
SUM(expression) — Adds up the values.
  expression: A numeric column or expression.
AVG(expression) — The average of the values.
  expression: A numeric column or expression.
MIN(expression) — The smallest value.
  expression: A column or expression.
MAX(expression) — The largest value.
  expression: A column or expression.
ROUND(number, decimals) — Rounds to a number of decimal places.
  number: The value to round.
  decimals: Decimal places.
ABS(number) — The absolute value.
  number: The value.
COALESCE(value1, value2, ...) — The first value that isn't NULL, e.g. COALESCE(Revenue, 0).
  value1: The first value to try.
  value2: The next value to try.
NULLIF(value1, value2) — NULL when the two values are equal, otherwise value1. Handy to avoid dividing by zero.
  value1: The value to return.
  value2: The value that turns it into NULL, e.g. 0.
CAST(expression AS type) — Converts a value to another type, e.g. CAST(Amount AS INT).
  expression: The value and the target type.
YEAR(date) — The year of a date.
  date: A date column or value.
MONTH(date) — The month (1–12) of a date.
  date: A date column or value.
DAY(date) — The day of the month.
  date: A date column or value.
DATEADD(datepart, number, date) — Adds an interval to a date, e.g. DATEADD(month, 1, MonthStart).
  datepart: day, month or year.
  number: How many; negative to subtract.
  date: The starting date.
DATEDIFF(datepart, startdate, enddate) — The number of intervals between two dates, e.g. DATEDIFF(day, OrderDate, ShipDate).
  datepart: day, month or year.
  startdate: The earlier date.
  enddate: The later date.
LEFT(text, length) — The first characters, e.g. LEFT(OrderDate, 7) for "2024-03".
  text: The text.
  length: How many characters.
RIGHT(text, length) — The last characters.
  text: The text.
  length: How many characters.
SUBSTRING(text, start, length) — Characters from the middle (1-based start).
  text: The text.
  start: Position of the first character.
  length: How many characters.
LEN(text) — Number of characters.
  text: The text.
UPPER(text) — Upper case.
  text: The text.
LOWER(text) — Lower case.
  text: The text.
TRIM(text) — Removes leading and trailing spaces.
  text: The text.
REPLACE(text, old, new) — Replaces every occurrence of old with new.
  text: The text.
  old: The text to replace.
  new: The replacement.
CONCAT(text1, text2, ...) — Joins texts.
  text1: The first text.
  text2: The next text.
ROW_NUMBER() — Window function: numbers rows 1, 2, 3… within each partition. Use with OVER (PARTITION BY … ORDER BY …).
RANK() — Window function: rank with gaps after ties (1, 1, 3). Use with OVER (ORDER BY …).
DENSE_RANK() — Window function: rank without gaps (1, 1, 2). Use with OVER (ORDER BY …).
NTILE(buckets) — Window function: splits ordered rows into n roughly equal groups, e.g. quartiles.
  buckets: How many groups, e.g. 4.
LAG(expression, [offset], [default]) — Window function: the value from an earlier row in the partition.
  expression: The column to read.
  offset: How many rows back (default 1).
  default: Returned when there's no earlier row.
LEAD(expression, [offset], [default]) — Window function: the value from a later row in the partition.
  expression: The column to read.
  offset: How many rows ahead (default 1).
  default: Returned when there's no later row.
FIRST_VALUE(expression) — Window function: the first value in the window frame.
  expression: The column to read.
LAST_VALUE(expression) — Window function: the last value in the window frame (set the frame to the whole partition).
  expression: The column to read.
OVER(PARTITION BY columns ORDER BY columns ROWS BETWEEN … AND …) — Turns an aggregate or ranking into a window function: per row, over the partition and frame.
  PARTITION: PARTITION BY restarts the window for each group.
`;
