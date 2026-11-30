export const R_DOCS = `
merge(x, y, by, all.x = FALSE) — Joins two data frames on key columns.
  x: The left data frame.
  y: The right data frame, e.g. Product[, c("ProductKey", "Category")].
  by: The key column name(s).
  all.x: TRUE keeps every row of x (left join).
aggregate(formula, data, FUN) — Groups and summarises, e.g. aggregate(Revenue ~ Category, data = m, FUN = sum).
  formula: value ~ group (use + for more groups).
  data: The data frame.
  FUN: The summary function, e.g. sum or mean.
tapply(X, INDEX, FUN) — Applies a function to values split by a group; returns a named vector.
  X: The values.
  INDEX: The group for each value.
  FUN: e.g. sum.
ave(x, group, FUN = mean) — Like tapply but returns one value per row (group-wise transform).
  x: The values.
  group: The group for each value.
  FUN: e.g. function(x) (x - mean(x)) / sd(x).
subset(x, subset, select) — Rows that meet a condition, and optionally some columns.
  x: The data frame.
  subset: The condition, e.g. Amount > 0.
  select: Columns to keep.
order(x, decreasing = FALSE) — The positions that would sort a vector; use df[order(df$Revenue, decreasing = TRUE), ].
  x: The values to sort by.
  decreasing: TRUE for largest first.
sort(x, decreasing = FALSE) — A sorted copy of a vector.
  x: The values.
  decreasing: TRUE for largest first.
head(x, n = 6) — The first n rows or items.
  x: The data.
  n: How many.
nrow(x) — Number of rows.
  x: A data frame.
ncol(x) — Number of columns.
  x: A data frame.
names(x) — Column names (or element names).
  x: The data frame or vector.
data.frame(...) — Builds a data frame from named columns, e.g. data.frame(Month = m, Forecast = f).
  ...: name = values pairs.
c(...) — Combines values into a vector.
  ...: The values.
paste(..., sep = " ") — Joins texts with a separator.
  ...: The texts.
  sep: The separator.
paste0(...) — Joins texts with no separator.
  ...: The texts.
format(x, big.mark = "", nsmall = 0) — Formats values as text, e.g. format(29160, big.mark = ",") or format(date, "%Y-%m").
  x: The values.
  big.mark: Thousands separator, e.g. ",".
  nsmall: Minimum decimal places.
round(x, digits = 0) — Rounds to decimal places.
  x: The values.
  digits: Decimal places.
sum(..., na.rm = FALSE) — The total.
  ...: The values.
  na.rm: TRUE to ignore NA.
mean(x, na.rm = FALSE) — The average.
  x: The values.
  na.rm: TRUE to ignore NA.
sd(x, na.rm = FALSE) — The standard deviation.
  x: The values.
  na.rm: TRUE to ignore NA.
min(..., na.rm = FALSE) — The smallest value.
  ...: The values.
  na.rm: TRUE to ignore NA.
max(..., na.rm = FALSE) — The largest value.
  ...: The values.
  na.rm: TRUE to ignore NA.
which.min(x) — Position of the smallest value.
  x: The values.
which.max(x) — Position of the largest value.
  x: The values.
cumsum(x) — Running total.
  x: The values.
ifelse(test, yes, no) — Vectorised IF: yes where the test is TRUE, no elsewhere.
  test: A TRUE/FALSE vector, e.g. rev == max(rev).
  yes: Value where TRUE.
  no: Value where FALSE.
is.na(x) — TRUE where a value is missing.
  x: The values.
unique(x) — The distinct values.
  x: The values.
length(x) — Number of items.
  x: The vector or list.
seq_len(length.out) — 1, 2, …, n.
  length.out: n.
as.Date(x, format) — Converts text to dates.
  x: The text.
  format: e.g. "%Y-%m-%d".
as.numeric(x) — Converts to numbers.
  x: The values.
as.integer(x) — Converts to whole numbers.
  x: The values.
lm(formula, data) — Fits a linear regression, e.g. lm(Revenue ~ t, data = m).
  formula: y ~ x1 + x2 (text columns become dummy variables).
  data: The data frame.
coef(object) — The fitted coefficients of a model.
  object: A model from lm().
predict(object, newdata) — Predictions from a model for new data.
  object: A model from lm().
  newdata: A data frame with the predictor columns, e.g. data.frame(t = 25:30).
summary(object) — Summary of a model; summary(fit)$r.squared gives R².
  object: A model or data.
barplot(height, names.arg = NULL, horiz = FALSE, col = NULL, border = NULL, main = NULL, las = NULL) — Bar chart.
  height: The bar values (a named vector uses its names as labels).
  names.arg: Labels under the bars.
  horiz: TRUE for horizontal bars.
  col: Bar colour(s).
  border: NA removes outlines.
  main: The title.
  las: 1 for upright labels.
plot(x, y, type = "p", col = NULL, lwd = 1, main = NULL, xlab = NULL, ylab = NULL, xaxt = "s") — Scatter or line plot; type = "l" for a line.
  x: The x values.
  y: The y values.
  type: "p" points, "l" line, "b" both.
  col: Colour.
  lwd: Line width.
  main: The title.
  xlab: X-axis label ("" for none).
  ylab: Y-axis label.
  xaxt: "n" hides the x axis (add your own with axis()).
lines(x, y, col = NULL, lwd = 1, lty = 1) — Adds a line to the current plot.
  x: The x values.
  y: The y values.
  col: Colour.
  lwd: Line width.
  lty: 2 for dashed.
points(x, y, pch = 1, col = NULL, cex = 1) — Adds points to the current plot.
  x: The x values.
  y: The y values.
  pch: Point shape; 19 is a solid dot.
  col: Colour.
  cex: Size.
text(x, y, labels, pos = NULL, cex = 1, xpd = FALSE) — Writes text on the plot (direct labels).
  x: X position(s).
  y: Y position(s).
  labels: The text(s).
  pos: 1 below, 2 left, 3 above, 4 right.
  cex: Size.
  xpd: TRUE lets text go outside the plot area.
abline(h = NULL, v = NULL, col = NULL, lty = 1) — Adds a horizontal or vertical reference line.
  h: Y value for a horizontal line.
  v: X value for a vertical line.
  col: Colour.
  lty: 2 for dashed.
axis(side, at = NULL, labels = TRUE) — Draws an axis yourself, e.g. axis(1, at = 1:12, labels = month.abb).
  side: 1 bottom, 2 left, 3 top, 4 right.
  at: Tick positions.
  labels: Tick labels.
par(las, bty, mar, mfrow) — Graphics settings applied before plotting, e.g. par(las = 1, bty = "l").
  las: 1 for upright axis labels.
  bty: "l" keeps only left/bottom lines, "n" none.
  mar: Margins c(bottom, left, top, right) in lines.
  mfrow: c(rows, cols) for several plots.
col2rgb(col) — The red/green/blue values of a colour.
  col: A colour name or hex code.
ggplot(data, mapping = aes()) — Starts a ggplot2 chart; add layers with +.
  data: The data frame.
  mapping: aes(x = …, y = …, fill = …).
aes(x, y, ...) — Maps columns to visual properties: x, y, fill, colour, label…
  x: Column for the x position.
  y: Column for the y position.
  ...: fill =, colour =, label =, group =.
geom_col(mapping = NULL, fill = NULL, width = NULL) — Bars whose height is the value (bar chart from summarised data).
  mapping: Extra aes().
  fill: One fill colour for all bars.
  width: Bar width.
geom_line(mapping = NULL, colour = NULL, linewidth = NULL, linetype = NULL) — A line through the points.
  mapping: Extra aes().
  colour: Line colour.
  linewidth: Thickness.
  linetype: "dashed" for a dashed line.
geom_point(mapping = NULL, colour = NULL, size = NULL) — Draws a point for each row (a scatter plot).
  mapping: Extra aes().
  colour: Point colour.
  size: Point size.
geom_text(mapping = NULL, hjust = 0.5, vjust = 0.5, size = 3.88) — Text labels, e.g. geom_text(aes(label = scales::comma(Revenue)), hjust = -0.1).
  mapping: aes(label = …).
  hjust: Horizontal adjustment (-0.1 just right of the point).
  vjust: Vertical adjustment.
  size: Text size (mm).
geom_vline(xintercept, colour = NULL, linetype = NULL) — Vertical reference line.
  xintercept: Where to draw it, e.g. 0.
  colour: Line colour.
  linetype: Style.
geom_hline(yintercept, colour = NULL, linetype = NULL) — Horizontal reference line.
  yintercept: Where to draw it.
  colour: Line colour.
  linetype: Style.
annotate(geom, x, y, label = NULL, colour = NULL, hjust = 0.5, size = NULL) — Adds a single mark or label at given coordinates.
  geom: "point", "text", "segment"…
  x: X position.
  y: Y position.
  label: Text for "text".
  colour: Colour.
  hjust: Horizontal adjustment.
  size: Size.
labs(title = NULL, subtitle = NULL, x = NULL, y = NULL) — Titles and axis labels; NULL removes an axis title.
  title: The chart title (state the takeaway).
  subtitle: A smaller line under it.
  x: X-axis title.
  y: Y-axis title.
theme_minimal(base_size = 11) — A clean theme with no background panel.
  base_size: Base font size.
theme(...) — Changes theme elements, e.g. theme(panel.grid = element_blank()).
  ...: element = element_blank() / element_text(…) / element_line(…).
element_blank() — Removes a theme element (e.g. gridlines or an axis).
facet_wrap(facets, nrow = NULL, ncol = NULL, scales = "fixed") — One small panel per value, e.g. facet_wrap(~Category).
  facets: ~ column.
  nrow: Rows of panels.
  ncol: Columns of panels.
  scales: "fixed" shares axes; "free_y" lets each panel scale.
scale_fill_identity() — Uses the fill values (colour codes in a column) exactly as written, with no legend.
scale_y_continuous(labels = waiver(), breaks = waiver()) — Y-axis settings, e.g. labels = scales::comma.
  labels: A labelling function such as scales::comma.
  breaks: Tick positions.
scale_x_continuous(labels = waiver(), breaks = waiver(), expand = waiver()) — X-axis settings.
  labels: Tick labels or a labelling function.
  breaks: Tick positions.
  expand: Padding, e.g. expansion(mult = c(0, 0.15)).
reorder(x, X) — Orders categories by a value, e.g. reorder(Category, Revenue) for sorted bars.
  x: The category column.
  X: The value to order by.
theme_set(new) — Sets the default theme for all later charts.
  new: A theme, e.g. theme_minimal(base_size = 11).
`;
