// Keyed by the last part of the name, so df.groupby(, ax.bar_label( and np.polyfit( all find their entry.
export const PYTHON_DOCS = `
DataFrame.groupby(by, as_index=True, sort=True, dropna=True) — Groups rows by one or more columns; follow with an aggregation like .sum() or .agg().
  by: Column name or list of names, e.g. "Category" or ["Year", "Category"].
  as_index: False keeps the group columns as normal columns (good for result tables).
  sort: Sort the group keys.
  dropna: Drop groups whose key is missing.
DataFrame.agg(func, axis=0) — Aggregates with one or more functions, or named aggregations: agg(Total=("Amount", "sum")).
  func: "sum", a list, a dict, or name=(column, function) pairs.
  axis: 0 for columns.
DataFrame.merge(right, how="inner", on=None, left_on=None, right_on=None, suffixes=("_x", "_y")) — Joins two DataFrames on key columns (like a SQL join or Merge Queries).
  right: The other DataFrame, e.g. Product[["ProductKey", "Category"]].
  how: "inner", "left", "right" or "outer".
  on: Key column(s) present in both.
  left_on: Key column(s) in the left frame.
  right_on: Key column(s) in the right frame.
  suffixes: Added to clashing column names.
DataFrame.sort_values(by, ascending=True, na_position="last") — Sorts rows by column values.
  by: Column name or list of names.
  ascending: False for largest first; a list for each column.
  na_position: "first" or "last".
DataFrame.reset_index(drop=False, names=None) — Turns the index back into a column (or drops it).
  drop: True to discard the index.
  names: Name for the new column.
DataFrame.assign(**columns) — Returns a copy with new or changed columns, e.g. assign(Revenue=df.Quantity * df.UnitPrice).
  columns: name=value pairs; a value can be a function of the frame.
DataFrame.pivot_table(values=None, index=None, columns=None, aggfunc="mean", fill_value=None) — Cross-tab: rows by index, columns by columns, aggregated values.
  values: The column to aggregate.
  index: Row grouping column(s).
  columns: Column grouping column(s).
  aggfunc: "sum", "mean", "count"…
  fill_value: Replace empty cells, e.g. 0.
DataFrame.melt(id_vars=None, value_vars=None, var_name=None, value_name="value") — Unpivots wide columns into rows.
  id_vars: Columns to keep.
  value_vars: Columns to unpivot (default all others).
  var_name: Name for the old-column-names column.
  value_name: Name for the values column.
DataFrame.rename(columns=None) — Renames columns, e.g. rename(columns={"old": "new"}).
  columns: A dict of old to new names.
DataFrame.drop(columns=None, index=None) — Removes columns or rows.
  columns: Column name(s) to remove.
  index: Row label(s) to remove.
DataFrame.drop_duplicates(subset=None, keep="first") — Removes duplicate rows.
  subset: Columns to compare (default all).
  keep: "first", "last" or False (drop all copies).
DataFrame.duplicated(subset=None, keep="first") — True for rows that repeat an earlier row.
  subset: Columns to compare.
  keep: Which copy is not flagged.
DataFrame.dropna(subset=None, how="any") — Removes rows with missing values.
  subset: Columns to check.
  how: "any" or "all".
DataFrame.fillna(value) — Replaces missing values.
  value: A value, or a dict per column.
DataFrame.isna() — True where values are missing.
DataFrame.head(n=5) — The first n rows.
  n: How many rows.
DataFrame.tail(n=5) — The last n rows.
  n: How many rows.
DataFrame.nlargest(n, columns) — The n rows with the largest values.
  n: How many rows.
  columns: Column(s) to rank by.
DataFrame.nsmallest(n, columns) — The n rows with the smallest values.
  n: How many rows.
  columns: Column(s) to rank by.
DataFrame.query(expr) — Filters rows with a text expression, e.g. query("Amount > 100 and Year == 2024").
  expr: The condition as text.
DataFrame.apply(func, axis=0) — Applies a function to each column (axis=0) or row (axis=1).
  func: The function.
  axis: 0 for columns, 1 for rows.
DataFrame.copy() — A copy, so changes don't affect the original (e.g. dataset.copy()).
DataFrame.describe() — Summary statistics for numeric columns.
DataFrame.corr(method="pearson") — Correlation matrix between numeric columns.
  method: "pearson", "spearman" or "kendall".
DataFrame.astype(dtype) — Converts column types, e.g. astype({"Year": int}).
  dtype: A type or a dict per column.
DataFrame.sum(axis=0, numeric_only=False) — Column (or row) totals.
  axis: 0 for columns, 1 for rows.
  numeric_only: Ignore non-numeric columns.
DataFrame.mean(axis=0, numeric_only=False) — Column (or row) averages.
  axis: 0 for columns, 1 for rows.
  numeric_only: Ignore non-numeric columns.
DataFrame.count() — Non-missing values per column.
DataFrame.nunique() — Number of distinct values (per column or in a Series).
Series.value_counts(normalize=False, ascending=False) — Counts each distinct value.
  normalize: True for shares instead of counts.
  ascending: Smallest counts first.
Series.unique() — The distinct values.
Series.isin(values) — True where the value is in the list.
  values: A list of allowed values.
Series.between(left, right, inclusive="both") — True where the value is between two bounds.
  left: Lower bound.
  right: Upper bound.
  inclusive: "both", "neither", "left" or "right".
Series.map(arg) — Replaces each value using a dict or function.
  arg: A dict, Series or function.
Series.cumsum() — Running total.
Series.shift(periods=1) — Moves values down (or up) by n rows: the previous row's value.
  periods: How many rows; negative moves up.
Series.pct_change(periods=1) — Change versus the previous row, as a fraction.
  periods: How many rows back.
Series.rolling(window, min_periods=None) — A moving window; follow with .mean() or .sum().
  window: Number of rows in the window.
  min_periods: Minimum rows needed for a result.
Series.rank(method="average", ascending=True) — Ranks values.
  method: "average", "min", "max", "first" or "dense".
  ascending: False ranks the largest as 1.
Series.round(decimals=0) — Rounds values.
  decimals: Decimal places.
Series.abs() — Absolute values.
Series.clip(lower=None, upper=None) — Limits values to a range.
  lower: Minimum.
  upper: Maximum.
Series.transform(func) — Like apply, but returns one value per row; after groupby it computes within each group.
  func: A function, e.g. lambda x: (x - x.mean()) / x.std().
Series.to_period(freq) — Converts dates to periods, e.g. .dt.to_period("M") for months.
  freq: "M" month, "Q" quarter, "Y" year.
Series.strftime(date_format) — Formats dates as text, e.g. .dt.strftime("%Y-%m").
  date_format: A format such as "%Y-%m-%d".
Series.contains(pat, case=True, na=None) — .str.contains: True where the text contains the pattern.
  pat: Text or regular expression.
  case: False to ignore case.
  na: Value for missing text.
Series.replace(to_replace, value) — Replaces values (or .str.replace for text).
  to_replace: The value or pattern to replace.
  value: The replacement.
Series.strip() — .str.strip: removes leading and trailing spaces.
Series.title() — .str.title: Capitalises Each Word.
Series.split(pat=None, expand=False) — .str.split: splits text.
  pat: The separator.
  expand: True to return separate columns.
pd.DataFrame(data=None, columns=None) — Builds a table, e.g. pd.DataFrame({"Month": months, "Forecast": values}).
  data: A dict of column lists, a list of rows, or an array.
  columns: Column names.
pd.to_datetime(arg, format=None, errors="raise") — Converts text or numbers to dates.
  arg: A column or value.
  format: e.g. "%Y-%m-%d".
  errors: "coerce" turns bad values into NaT.
pd.Timestamp(value) — A single date-time, e.g. pd.Timestamp("2024-12-31").
  value: Text or numbers for the date.
pd.Period(value, freq=None) — A single period, e.g. pd.Period("2024-07", freq="M").
  value: The period as text.
  freq: "M", "Q", "Y"…
pd.period_range(start=None, end=None, periods=None, freq=None) — A range of periods, e.g. 6 months from "2025-01".
  start: First period.
  end: Last period.
  periods: How many.
  freq: "M", "Q", "Y"…
pd.get_dummies(data, columns=None, drop_first=False, dtype=None) — One 0/1 column per category (for regression).
  data: A column or DataFrame.
  columns: Which columns to encode.
  drop_first: Drop one category to avoid redundancy.
  dtype: e.g. float.
pd.concat(objs, axis=0, ignore_index=False) — Stacks DataFrames (rows) or joins them side by side (axis=1).
  objs: A list of DataFrames.
  axis: 0 stacks rows, 1 adds columns.
  ignore_index: Renumber the rows.
pd.cut(x, bins, labels=None) — Puts numbers into bands.
  x: The values.
  bins: Band edges, e.g. [0, 100, 500, float("inf")].
  labels: Names for the bands.
pd.qcut(x, q, labels=None) — Puts numbers into equal-sized groups (quantiles).
  x: The values.
  q: Number of groups, e.g. 4.
  labels: Names for the groups.
np.where(condition, x, y) — Picks x where the condition is True, y elsewhere (a vectorised IF).
  condition: A True/False array, e.g. df["Amount"] > 0.
  x: Value where True.
  y: Value where False.
np.select(condlist, choicelist, default=0) — Like nested IFs: the first matching choice per row.
  condlist: A list of conditions.
  choicelist: The values for each condition.
  default: Value when none match.
np.arange(start, stop=None, step=1) — Evenly spaced numbers, stop not included: np.arange(1, 4) is [1, 2, 3].
  start: First value (or stop if it's the only argument).
  stop: End (not included).
  step: Gap between values.
np.polyfit(x, y, deg) — Fits a polynomial by least squares; deg=1 gives slope and intercept of a straight line.
  x: The x values, e.g. month numbers.
  y: The y values.
  deg: 1 for a straight line.
np.polyval(p, x) — Evaluates a fitted polynomial at x.
  p: Coefficients from np.polyfit.
  x: Where to evaluate.
np.linalg.lstsq(a, b, rcond=None) — Least-squares solution: the regression coefficients for X·coef ≈ y.
  a: The design matrix X (include a column of 1s for the intercept).
  b: The target y.
  rcond: Pass None.
np.column_stack(tup) — Puts 1-D arrays side by side as columns.
  tup: A list of arrays, e.g. [np.ones(n), x1, x2].
np.mean(a) — The average.
  a: The values.
np.std(a, ddof=0) — The standard deviation.
  a: The values.
  ddof: 1 for the sample standard deviation.
np.abs(x) — Absolute values.
  x: The values.
np.round(a, decimals=0) — Rounds values.
  a: The values.
  decimals: Decimal places.
np.ones(shape) — An array of ones (e.g. the intercept column).
  shape: How many.
plt.subplots(nrows=1, ncols=1, figsize=None, sharex=False, sharey=False) — Creates a figure and axes: fig, ax = plt.subplots().
  nrows: Rows of panels.
  ncols: Columns of panels.
  figsize: (width, height) in inches.
  sharex: Share the x axis between panels.
  sharey: Share the y axis so panels compare fairly.
ax.bar(x, height, width=0.8, color=None) — Vertical bars.
  x: The categories.
  height: The bar values.
  width: Bar width.
  color: One colour or a list per bar.
ax.barh(y, width, height=0.8, color=None) — Horizontal bars (best for long category names).
  y: The categories (drawn bottom to top).
  width: The bar values.
  height: Bar thickness.
  color: One colour or a list per bar.
ax.plot(x, y, color=None, linewidth=None, linestyle="-", marker=None, label=None) — Draws a line.
  x: The x values.
  y: The y values.
  color: Line colour, e.g. "#2563EB".
  linewidth: Thickness.
  linestyle: "-" solid, "--" dashed, ":" dotted.
  marker: e.g. "o".
  label: Text for a legend.
ax.scatter(x, y, s=None, color=None) — Draws points.
  x: The x values.
  y: The y values.
  s: Point size.
  color: Point colour.
ax.bar_label(container, labels=None, fmt="%g", padding=0) — Writes values on bars, e.g. ax.bar_label(bars, fmt="{:,.0f}", padding=3).
  container: The bars returned by ax.bar / ax.barh.
  labels: Custom label texts.
  fmt: Number format, e.g. "{:,.0f}".
  padding: Gap from the bar end, in points.
ax.annotate(text, xy, xytext=None, textcoords=None, arrowprops=None) — Text pointing at a data point, optionally with an arrow.
  text: The label.
  xy: The point (x, y) to point at.
  xytext: Where the text sits.
  textcoords: "offset points" to place it relative to xy.
  arrowprops: e.g. dict(arrowstyle="-", color="#555").
ax.text(x, y, s, color=None, ha="left", va="baseline", fontweight=None) — Writes text at a data position (direct labels).
  x: X position.
  y: Y position.
  s: The text.
  color: Text colour.
  ha: Horizontal alignment.
  va: Vertical alignment, e.g. "center".
  fontweight: e.g. "bold".
ax.set_title(label, loc="center", fontsize=None) — The axes title; loc="left" for a report-style title.
  label: The title text (state the takeaway).
  loc: "left", "center" or "right".
  fontsize: Size.
ax.set_xlabel(label) — The x-axis label.
  label: The text.
ax.set_ylabel(label) — The y-axis label.
  label: The text.
ax.set_xticks(ticks, labels=None) — Where the x ticks go, and optionally their labels.
  ticks: Positions.
  labels: Texts for them.
ax.axvline(x=0, color=None, linewidth=None, linestyle="-") — A vertical reference line, e.g. on-budget at 0.
  x: Where to draw it.
  color: Line colour.
  linewidth: Thickness.
  linestyle: Style.
ax.axhline(y=0, color=None, linewidth=None, linestyle="-") — A horizontal reference line.
  y: Where to draw it.
  color: Line colour.
  linewidth: Thickness.
  linestyle: Style.
ax.legend(loc="best") — Shows a legend for labelled series (consider direct labels instead).
  loc: Position.
ax.set_visible(visible) — Shows or hides an element, e.g. ax.xaxis.set_visible(False) or spines[...].set_visible(False).
  visible: True or False.
ax.set_major_formatter(formatter) — Number format on an axis, e.g. ax.yaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}")).
  formatter: A formatter object.
ax.tick_params(axis="both", length=None, labelsize=None) — Tick appearance, e.g. tick_params(axis="y", length=0).
  axis: "x", "y" or "both".
  length: Tick mark length.
  labelsize: Label size.
StrMethodFormatter(fmt) — An axis formatter from a format string, e.g. "{x:,.0f}" for thousands separators.
  fmt: The format, using x for the value.
fig.tight_layout() — Adjusts spacing so labels don't overlap.
fig.suptitle(t, x=0.5, ha="center", fontweight=None) — A title for the whole figure.
  t: The text.
  x: Horizontal position (0.01 for left).
  ha: Alignment.
  fontweight: e.g. "bold".
plt.title(label) — Title on the current axes (prefer ax.set_title).
  label: The text.
plt.show() — Displays the figure (Power BI renders the current figure for you).
pd.read_excel(io, sheet_name=0, header=0, usecols=None, nrows=None, skiprows=None, dtype=None, index_col=None) — Reads an Excel sheet into a DataFrame (needs openpyxl for .xlsx).
  io: File path or ExcelFile, e.g. "pedal-and-co.xlsx".
  sheet_name: Name or position; a list for several sheets; None for every sheet (returns a dict).
  header: Row number (0-based) holding the column names, e.g. 3 when titles sit above the table.
  usecols: Columns to keep: a list of names or Excel letters like "B:G".
  nrows: How many data rows to read (stop before a Total row).
  skiprows: Rows to skip at the top.
  dtype: Force types, e.g. str to read everything as text.
  index_col: Column to use as the row index, e.g. 0.
pd.ExcelFile(path) — Opens a workbook once; .sheet_names lists its sheets, and you can pass it to read_excel.
  path: The .xlsx file.
DataFrame.to_excel(excel_writer, sheet_name="Sheet1", index=True, startrow=0, startcol=0) — Writes the DataFrame to an Excel sheet.
  excel_writer: File path, or a pd.ExcelWriter for several sheets in one file.
  sheet_name: The sheet to write.
  index: False to leave out the row index.
  startrow: Row to start at (0-based), leaving room for a title.
  startcol: Column to start at (0-based).
pd.ExcelWriter(path, engine=None, mode="w") — Writes several sheets into one workbook; use it in a with block.
  path: The file to create.
  engine: "openpyxl" (default for .xlsx when installed).
  mode: "w" to create, "a" to add sheets to an existing file.
Series.idxmax(skipna=True) — The index label of the largest value; with groupby, the row of each group's maximum.
  skipna: Ignore missing values.
Series.median(skipna=True) — The middle value.
  skipna: Ignore missing values.
openpyxl.load_workbook(filename, data_only=False, read_only=False) — Opens an .xlsx workbook to read or edit cells, styles and formulas.
  filename: The .xlsx file.
  data_only: True returns the last values Excel calculated instead of formulas (None if Excel never saved the file).
  read_only: True for fast reading of big files.
openpyxl.Workbook() — A new, empty workbook; wb.active is its first sheet.
Worksheet.iter_rows(min_row=None, max_row=None, min_col=None, max_col=None, values_only=False) — Loops over rows of cells (or of values).
  min_row: First row (1-based).
  max_row: Last row.
  min_col: First column (1-based).
  max_col: Last column.
  values_only: True gives plain values instead of cell objects.
Worksheet.append(iterable) — Adds a row of values after the last used row.
  iterable: A list such as ["Total", "=SUM(B2:B5)"].
openpyxl.styles.Font(name=None, size=None, bold=False, italic=False, color=None) — A font style; assign it to cell.font.
  name: Font name, e.g. "Calibri".
  size: Point size.
  bold: True for bold.
  italic: True for italic.
  color: Hex colour like "FF2A63C9".
openpyxl.styles.PatternFill(fill_type=None, start_color=None, end_color=None) — A cell background; assign it to cell.fill.
  fill_type: "solid" for a plain colour.
  start_color: Hex colour.
  end_color: Hex colour (same as start for solid).
openpyxl.chart.BarChart() — A native Excel bar/column chart; add data with add_data, categories with set_categories, then ws.add_chart.
openpyxl.chart.Reference(worksheet, min_col=None, min_row=None, max_col=None, max_row=None) — A cell range for chart data or categories.
  worksheet: The sheet holding the data.
  min_col: First column (1-based).
  min_row: First row (include the header row for series names).
  max_col: Last column.
  max_row: Last row.
Worksheet.add_chart(chart, anchor=None) — Places a chart on the sheet.
  chart: A chart such as BarChart().
  anchor: Top-left cell, e.g. "D2".
xl(source, headers=False) — Python in Excel: reads Excel data into Python. One cell gives a value; a range, table or Power Query connection gives a DataFrame.
  source: A range ("A1:B5", "Inputs!B2"), a table ("Sales[#All]", "Product[UnitPrice]") or a Power Query query name ("Invoices").
  headers: True when the first row holds column names.
`;
