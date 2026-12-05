import { code, concept, fill, lesson, mcq, unit } from "./types";

/*
 * ggplot2 visuals. ggplot2 is installed into webR the first time a lesson
 * needs it (see rPackagesFor in run.ts). Checks inspect the ggplot object
 * with the .gg_* helpers defined in r-scripts.ts, so they don't depend on
 * how the chart is drawn.
 *
 * The data-prep blocks are exported so tests can run them in plain webR
 * (ggplot2 can't be installed in the build sandbox).
 */

export const GG_PREP = {
  cats: `m <- merge(dataset, Product[, c("ProductKey", "Category")], by = "ProductKey")
m$Revenue <- m$Quantity * m$UnitPrice * (1 - m$Discount)
cats <- aggregate(Revenue ~ Category, data = m, FUN = sum)`,
  prods: `s <- dataset[format(dataset$OrderDate, "%Y") == "2024", ]
s <- merge(s, Product[, c("ProductKey", "Product")], by = "ProductKey")
s$Revenue <- s$Quantity * s$UnitPrice * (1 - s$Discount)
prods <- aggregate(Revenue ~ Product, data = s, FUN = sum)`,
  variance: `e <- dataset[format(dataset$ExpenseDate, "%Y") == "2024", ]
b <- Budget[format(Budget$MonthStart, "%Y") == "2024", ]
v <- merge(aggregate(Amount ~ Account, data = e, FUN = sum),
           aggregate(BudgetAmount ~ Account, data = b, FUN = sum), by = "Account")
v$Variance <- v$Amount - v$BudgetAmount`,
  cash: `d <- aggregate(Amount ~ TxnDate, data = dataset, FUN = sum)
d <- d[order(d$TxnDate), ]
d$Balance <- cumsum(d$Amount)
low <- d[which.min(d$Balance), ]`,
  monthly: `s <- dataset[format(dataset$OrderDate, "%Y") == "2024", ]
s <- merge(s, Product[, c("ProductKey", "Category")], by = "ProductKey")
s$Revenue <- s$Quantity * s$UnitPrice * (1 - s$Discount)
s$Month <- as.integer(format(s$OrderDate, "%m"))
mc <- aggregate(Revenue ~ Category + Month, data = s, FUN = sum)`,
};

const LIB = "library(ggplot2)\n";
const P = (k: keyof typeof GG_PREP) => LIB + GG_PREP[k];

const IS_PLOT = `.pbi_expect(exists("p") && .gg_is(p), "Store the chart in p (p <- ggplot(...) + ...) and print it with p on the last line.")\n`;
const BARS = `d <- .gg_layer_data(p, c("GeomCol", "GeomBar"))\n.pbi_expect(!is.null(d), "Draw the bars with geom_col().")\n`;

export const rGgplotUnits = [
  unit("ggplot2 visuals", "The same clean-chart habits with ggplot2: themes, reorder(), identity colours, direct labels, reference lines, annotations and facets.", [
    lesson("Clean ggplot2 basics", [
      concept(
        "Charts in layers",
        "ggplot2 builds a chart from layers joined with `+`:\n\n- `ggplot(data, aes(x = ..., y = ...))` says which columns go where,\n- `geom_col()`, `geom_line()`, `geom_text()` draw the marks,\n- `labs()` writes the title, `theme_minimal()` clears the grey background.\n\nKeep the chart in a variable `p` and end with `p` to draw it. The first ggplot2 exercise installs the package into R in your browser, which can take up to a minute; after that it's instant.",
        {
          analogy: "Building a burger. ggplot() is the bun, aes() decides what goes where, each geom is a layer you stack on, and the theme is the plate you serve it on.",
          code: 'library(ggplot2)\np <- ggplot(cats, aes(x = Revenue, y = reorder(Category, Revenue))) +\n  geom_col(fill = "#2563EB") +\n  labs(title = "Bikes bring in most of our revenue", x = NULL, y = NULL) +\n  theme_minimal()\np',
        },
      ),
      code({
        prompt: "`cats` has Revenue per Category. Make a clean bar chart in `p`: horizontal bars **sorted by revenue** with `y = reorder(Category, Revenue)`, a **takeaway title** (20+ characters) in `labs()`, and `theme_minimal()`. End with `p`.",
        starter: `${P("cats")}\n\np <- ggplot(cats, aes(x = Category, y = Revenue)) +\n  geom_col()\np`,
        solution: `${P("cats")}\n\np <- ggplot(cats, aes(x = Revenue, y = reorder(Category, Revenue))) +\n  geom_col(fill = "#2563EB") +\n  labs(title = "Bikes bring in most of our revenue", x = NULL, y = NULL) +\n  theme_minimal()\np`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["ggplot", "reorder"],
          chartCheck: `${IS_PLOT}${BARS}.pbi_expect(.gg_sorted(d), "Sort the bars by value: y = reorder(Category, Revenue).")
.pbi_expect(nchar(.gg_title(p)) >= 20, 'Add a takeaway title (20+ characters): labs(title = "Bikes bring in most of our revenue")')
.pbi_expect(.gg_has_theme(p), "Swap the grey default background for a clean theme: + theme_minimal()")`,
        },
        hints: ["aes(x = Revenue, y = reorder(Category, Revenue)) gives sorted horizontal bars.", 'labs(title = "...", x = NULL, y = NULL)', "+ theme_minimal()"],
      }),
      code({
        prompt: "Highlight the top category. Add a column **Colour**: `\"#2563EB\"` for the biggest Revenue, `\"grey75\"` for the rest. Map it with `aes(fill = Colour)` and add `scale_fill_identity()` so ggplot2 uses those colours as they are.",
        starter: `${P("cats")}\n\np <- ggplot(cats, aes(x = Revenue, y = reorder(Category, Revenue))) +\n  geom_col(fill = "#2563EB") +\n  labs(title = "Bikes bring in most of our revenue", x = NULL, y = NULL) +\n  theme_minimal()\np`,
        solution: `${P("cats")}\ncats$Colour <- ifelse(cats$Revenue == max(cats$Revenue), "#2563EB", "grey75")\n\np <- ggplot(cats, aes(x = Revenue, y = reorder(Category, Revenue), fill = Colour)) +\n  geom_col() +\n  scale_fill_identity() +\n  labs(title = "Bikes bring in most of our revenue", x = NULL, y = NULL) +\n  theme_minimal()\np`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["scale_fill_identity"],
          chartCheck: `${IS_PLOT}${BARS}top <- d$fill[which.max(.gg_size(d))]
.pbi_expect(length(unique(d$fill)) == 2, "Use exactly two colours: grey for context and one accent.")
.pbi_expect(sum(d$fill == top) == 1, "Only the biggest bar should get the accent colour.")
.pbi_expect(!.gg_greyish(top) && all(.gg_greyish(d$fill[d$fill != top])), 'Accent on the top bar, grey ("grey75") on the rest.')`,
        },
        hints: ['cats$Colour <- ifelse(cats$Revenue == max(cats$Revenue), "#2563EB", "grey75")', "aes(..., fill = Colour) and + scale_fill_identity()", 'Remove fill = "#2563EB" from geom_col(), or it overrides the mapping.'],
      }),
      mcq(
        "What does `reorder(Category, Revenue)` do?",
        ["Sorts the data frame rows", "Orders the categories on the axis by their Revenue", "Renames the categories", "Removes duplicate categories"],
        1,
        "It turns Category into a factor whose levels follow Revenue, so the axis order follows the values. The data itself is untouched.",
      ),
      code({
        prompt: "`prods` is 2024 revenue per product. Label every bar with `geom_text(aes(label = scales::comma(Revenue)), hjust = -0.1)`, then remove the clutter the labels make redundant: `theme(panel.grid = element_blank(), axis.text.x = element_blank())`.",
        starter: `${P("prods")}\n\np <- ggplot(prods, aes(x = Revenue, y = reorder(Product, Revenue))) +\n  geom_col(fill = "#2563EB") +\n  labs(title = "City Bike led 2024 revenue", x = NULL, y = NULL) +\n  theme_minimal()\np`,
        solution: `${P("prods")}\n\np <- ggplot(prods, aes(x = Revenue, y = reorder(Product, Revenue))) +\n  geom_col(fill = "#2563EB") +\n  geom_text(aes(label = scales::comma(Revenue)), hjust = -0.1, size = 3.5) +\n  scale_x_continuous(expand = expansion(mult = c(0, 0.15))) +\n  labs(title = "City Bike led 2024 revenue", x = NULL, y = NULL) +\n  theme_minimal() +\n  theme(panel.grid = element_blank(), axis.text.x = element_blank())\np`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["geom_text"],
          chartCheck: `${IS_PLOT}t <- .gg_layer_data(p, c("GeomText", "GeomLabel"))
.pbi_expect(!is.null(t), "Label the bars with geom_text(aes(label = scales::comma(Revenue)), hjust = -0.1)")
.pbi_expect(any(grepl(",", t$label)), "Format the labels with thousands separators: scales::comma(Revenue)")
.pbi_expect(.gg_blank(p, c("panel.grid", "panel.grid.major", "panel.grid.major.x")), "Remove the gridlines: theme(panel.grid = element_blank())")
.pbi_expect(.gg_blank(p, c("axis.text", "axis.text.x")), "Hide the x axis numbers, the labels already say it: theme(axis.text.x = element_blank())")`,
        },
        hints: ["geom_text(aes(label = scales::comma(Revenue)), hjust = -0.1, size = 3.5)", "theme(panel.grid = element_blank(), axis.text.x = element_blank()) goes after theme_minimal().", "scale_x_continuous(expand = expansion(mult = c(0, 0.15))) leaves room for the labels."],
      }),
      fill("Remove every gridline.", "theme(panel.grid = ___())", ["element_blank"], "element_blank() removes a theme element entirely: no line, no space reserved. Setting panel.grid removes major and minor gridlines together, which is a quick way to declutter a chart that already has data labels.", ["element_blank", "element_line", "element_none", "blank_element"]),
    ]),
    lesson("Business charts with ggplot2", [
      concept(
        "Reference lines, annotations, facets",
        "- `geom_vline(xintercept = 0)` draws the on-budget line on a variance chart.\n- `annotate(\"point\" or \"text\", x = ..., y = ...)` points at one value, like the lowest cash balance.\n- `scale_y_continuous(labels = scales::comma)` turns 12000 into 12,000.\n- `facet_wrap(~Category)` draws one small chart per category with shared axes.",
        {
          analogy: "A tour guide's finger. The data is the whole cathedral; annotate() points at the one gargoyle you need to see.",
          code: 'p <- ggplot(d, aes(TxnDate, Balance)) +\n  geom_line(colour = "#2563EB") +\n  annotate("point", x = low$TxnDate, y = low$Balance, colour = "#C2410C") +\n  scale_y_continuous(labels = scales::comma)',
        },
      ),
      code({
        prompt: "`dataset` is Expenses and `v` has 2024 Variance (actual − budget) per Account. Build a variance chart: a **Colour** column (`\"#C2410C\"` when Variance > 0, else `\"grey75\"`) used with `scale_fill_identity()`, and a **zero line** with `geom_vline(xintercept = 0)`.",
        starter: `${P("variance")}\n\np <- ggplot(v, aes(x = Variance, y = reorder(Account, Variance))) +\n  geom_col() +\n  theme_minimal()\np`,
        solution: `${P("variance")}\nv$Colour <- ifelse(v$Variance > 0, "#C2410C", "grey75")\n\np <- ggplot(v, aes(x = Variance, y = reorder(Account, Variance), fill = Colour)) +\n  geom_col() +\n  scale_fill_identity() +\n  geom_vline(xintercept = 0, colour = "grey20") +\n  labs(title = "Marketing and bank fees ran over budget in 2024", x = NULL, y = NULL) +\n  theme_minimal()\np`,
        check: {
          dataset: "Expenses",
          runOnly: true,
          mustUse: ["geom_vline"],
          chartCheck: `${IS_PLOT}${BARS}.pbi_expect(nrow(d) == 8, "Draw one bar per account (8).")
sg <- .gg_signed(d)
.pbi_expect(length(unique(d$fill[sg > 0])) == 1 && length(unique(d$fill[sg <= 0])) == 1 && d$fill[sg > 0][1] != d$fill[sg <= 0][1], 'Colour by sign: v$Colour <- ifelse(v$Variance > 0, "#C2410C", "grey75") with scale_fill_identity()')
.pbi_expect(.gg_zero_line(p), "Add the on-budget line: geom_vline(xintercept = 0)")`,
        },
        hints: ['v$Colour <- ifelse(v$Variance > 0, "#C2410C", "grey75")', "aes(..., fill = Colour) + scale_fill_identity()", 'geom_vline(xintercept = 0, colour = "grey20")'],
      }),
      code({
        prompt: "`dataset` is CashTransactions; `d` has the daily running Balance and `low` is the row with the lowest balance. Plot the line, **mark the low** with `annotate(\"point\", ...)` and a text label, and format the y axis with `scale_y_continuous(labels = scales::comma)`.",
        starter: `${P("cash")}\n\np <- ggplot(d, aes(TxnDate, Balance)) +\n  geom_line(colour = "#2563EB") +\n  theme_minimal()\np`,
        solution: `${P("cash")}\n\np <- ggplot(d, aes(TxnDate, Balance)) +\n  geom_line(colour = "#2563EB") +\n  annotate("point", x = low$TxnDate, y = low$Balance, colour = "#C2410C", size = 2.5) +\n  annotate("text", x = low$TxnDate, y = low$Balance, label = paste("Low:", scales::comma(low$Balance)),\n           hjust = 1.1, size = 3.5) +\n  scale_y_continuous(labels = scales::comma) +\n  labs(title = "Cash got tight in spring 2024", x = NULL, y = NULL) +\n  theme_minimal()\np`,
        check: {
          dataset: "CashTransactions",
          runOnly: true,
          mustUse: ["annotate"],
          chartCheck: `${IS_PLOT}.pbi_expect(!is.null(.gg_layer_data(p, "GeomLine")), "Draw the balance with geom_line().")
marks <- .gg_all_layer_data(p, c("GeomPoint", "GeomText", "GeomLabel"))
.pbi_expect(any(vapply(marks, function(m) any(abs(m$y - min(d$Balance)) < 1), TRUE)), 'Mark the lowest balance: annotate("point", x = low$TxnDate, y = low$Balance)')
.pbi_expect(.gg_custom_labels(p, "y"), "Format the y axis: scale_y_continuous(labels = scales::comma)")`,
        },
        hints: ['annotate("point", x = low$TxnDate, y = low$Balance, colour = "#C2410C")', 'annotate("text", x = low$TxnDate, y = low$Balance, label = paste("Low:", scales::comma(low$Balance)), hjust = 1.1)', "scale_y_continuous(labels = scales::comma)"],
      }),
      code({
        prompt: "`mc` has 2024 Revenue per Category and Month. Instead of four coloured lines on one chart, draw **one panel per category** with `facet_wrap(~Category)`, each a single blue line.",
        starter: `${P("monthly")}\n\np <- ggplot(mc, aes(Month, Revenue, colour = Category)) +\n  geom_line() +\n  theme_minimal()\np`,
        solution: `${P("monthly")}\n\np <- ggplot(mc, aes(Month, Revenue)) +\n  geom_line(colour = "#2563EB", linewidth = 1) +\n  facet_wrap(~Category) +\n  scale_x_continuous(breaks = c(1, 4, 7, 10), labels = c("Jan", "Apr", "Jul", "Oct")) +\n  scale_y_continuous(labels = scales::comma) +\n  labs(title = "2024 monthly revenue by category", x = NULL, y = NULL) +\n  theme_minimal()\np`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["facet_wrap"],
          chartCheck: `${IS_PLOT}l <- .gg_layer_data(p, "GeomLine")
.pbi_expect(!is.null(l), "Draw the trend with geom_line().")
.pbi_expect(length(unique(l$PANEL)) == 4, "Make one panel per category: + facet_wrap(~Category)")
.pbi_expect(length(unique(l$colour)) == 1, 'Use one colour in every panel; the panel titles already name the category. geom_line(colour = "#2563EB")')`,
        },
        hints: ["Drop colour = Category from aes().", "+ facet_wrap(~Category)", 'geom_line(colour = "#2563EB", linewidth = 1)'],
      }),
      concept(
        "A house theme for Power BI R visuals",
        "Set your style once at the top of each R visual with `theme_set()`, so every chart matches:\n\n- ggplot2 is available in the Power BI service as well as Desktop.\n- Power BI draws the plot your script prints, so end with `p` (or `print(p)`).\n- Like Python visuals, Power BI removes duplicate rows from `dataset`; add a unique column if every row matters.",
        {
          analogy: "A restaurant's plating guide: whoever cooks, the dish leaves the kitchen looking the same.",
          code: 'theme_set(\n  theme_minimal(base_size = 11) +\n    theme(panel.grid.minor = element_blank(),\n          plot.title = element_text(face = "bold"),\n          plot.title.position = "plot")\n)',
        },
      ),
      mcq(
        "Why use `scale_fill_identity()` with a Colour column?",
        ["It makes the colours colour-blind safe", "It uses the colour values in the column exactly as written, with no legend", "It sorts the bars", "It's required for geom_col()"],
        1,
        "Normally ggplot2 maps values to its own palette and adds a legend. Identity scales take \"#2563EB\" literally, which is what you want when you've already chosen the colours.",
      ),
    ]),
  ]),
];
