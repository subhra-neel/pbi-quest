import { code, concept, fill, lesson, match, mcq, unit } from "./types";

/*
 * Crisp, clean visuals in base R (always available in Power BI's R visual).
 * Each exercise is graded by a chartCheck that runs right after the learner's
 * code, while the plot device is still open, so par() settings can be read.
 */

const CAT_REV = `m <- merge(dataset, Product[, c("ProductKey", "Category")], by = "ProductKey")
m$Revenue <- m$Quantity * m$UnitPrice * (1 - m$Discount)
rev <- tapply(m$Revenue, m$Category, sum)`;

const PROD_REV = `s <- dataset[format(dataset$OrderDate, "%Y") == "2024", ]
s <- merge(s, Product[, c("ProductKey", "Product")], by = "ProductKey")
s$Revenue <- s$Quantity * s$UnitPrice * (1 - s$Discount)
rev <- tapply(s$Revenue, s$Product, sum)`;

const MONTHLY = `s <- dataset[format(dataset$OrderDate, "%Y") == "2024", ]
s$Revenue <- s$Quantity * s$UnitPrice * (1 - s$Discount)
monthly <- tapply(s$Revenue, as.integer(format(s$OrderDate, "%m")), sum)`;

const VARIANCE = `e <- dataset[format(dataset$ExpenseDate, "%Y") == "2024", ]
b <- Budget[format(Budget$MonthStart, "%Y") == "2024", ]
actual <- tapply(e$Amount, e$Account, sum)
budget <- tapply(b$BudgetAmount, b$Account, sum)
var <- sort(actual - budget[names(actual)])`;

const CASH = `bal <- cumsum(tapply(dataset$Amount, as.character(dataset$TxnDate), sum))
days <- as.Date(names(bal))`;

const IS_GREY = `.grey <- function(x) { m <- col2rgb(x) / 255; apply(m, 2, function(v) max(v) - min(v) < 0.12) }\n`;

export const rVisualUnits = [
  unit("Crisp, clean visuals", "Declutter, sort, colour with purpose and label directly, using base R graphics in an R visual.", [
    lesson("Declutter and sort", [
      concept(
        "Set the table with par()",
        "Base R draws with sensible but busy defaults: a box around everything, axis numbers turned sideways, a border on every bar. `par()` changes the settings **before** you draw:\n\n- `las = 1` turns every axis label upright,\n- `bty = \"l\"` keeps only the left and bottom lines (`\"n\"` for none),\n- `mar = c(bottom, left, top, right)` sets the margins in lines of text, so long names have room.\n\nIn `barplot()`, `border = NA` removes the outlines around the bars.",
        {
          analogy: "Laying the table before guests sit down. par() decides where the plates go; the plot is the food. Change the table after serving and nobody notices.",
          code: 'par(las = 1, bty = "l", mar = c(3, 8, 3, 1))\nbarplot(sort(rev), horiz = TRUE, border = NA, col = "#2563EB")',
        },
      ),
      code({
        prompt: "`rev` is revenue per category. Sort it **high to low**, make the axis labels upright with `par(las = 1)`, and draw it with `barplot(..., border = NA)` and a takeaway title in `main`.",
        starter: `${CAT_REV}\n\nbarplot(rev, main = "Revenue by category")`,
        solution: `${CAT_REV}\nrev <- sort(rev, decreasing = TRUE)\n\npar(las = 1)\nbarplot(rev, border = NA, col = "#2563EB", main = "Bikes bring in most of our revenue")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["barplot", "border"],
          chartCheck: `.pbi_expect(!is.unsorted(rev(rev)), "Sort high to low first: rev <- sort(rev, decreasing = TRUE)")
.pbi_expect(par("las") == 1, "Make the axis labels upright with par(las = 1) before you draw.")`,
        },
        hints: ["rev <- sort(rev, decreasing = TRUE)", "par(las = 1) goes before barplot().", 'barplot(rev, border = NA, col = "#2563EB", main = "...")'],
      }),
      code({
        prompt: "`rev` is 2024 revenue per product: twelve names that don't fit under vertical bars. Draw **horizontal** bars (`horiz = TRUE`), sorted so the **biggest is at the top**, and widen the **left margin** (`mar`) to 7 lines or more so the names fit.",
        starter: `${PROD_REV}\n\nbarplot(rev)`,
        solution: `${PROD_REV}\nrev <- sort(rev)\n\npar(las = 1, mar = c(3, 8, 3, 1))\nbarplot(rev, horiz = TRUE, border = NA, col = "#2563EB", main = "City Bike led 2024 revenue")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["horiz"],
          chartCheck: `.pbi_expect(length(rev) == 12, "Keep one value per product (12).")
.pbi_expect(!is.unsorted(rev), "Sort ascending with rev <- sort(rev): horizontal bars are drawn from the bottom up, so the biggest ends on top.")
.pbi_expect(par("mar")[2] >= 7, "Widen the left margin so the names fit: par(mar = c(3, 8, 3, 1))")
.pbi_expect(par("las") == 1, "Keep the product names upright with par(las = 1).")`,
        },
        hints: ["rev <- sort(rev)", "par(las = 1, mar = c(3, 8, 3, 1))", "barplot(rev, horiz = TRUE, border = NA)"],
      }),
      mcq(
        "What does `par(las = 1)` change?",
        ["The line width", "All axis labels are drawn horizontally", "The chart gets a legend", "Bars are drawn horizontally"],
        1,
        "las is the label style. 1 means always horizontal, so you never tilt your head to read a number.",
      ),
      code({
        prompt: "`monthly` is 2024 revenue per month (1 to 12). Draw a clean line: set `par(bty = \"l\", las = 1)`, plot with `type = \"l\"`, `lwd = 2` and `xaxt = \"n\"`, then add month names with `axis(1, at = 1:12, labels = month.abb)`.",
        starter: `${MONTHLY}\n\nplot(monthly)`,
        solution: `${MONTHLY}\n\npar(bty = "l", las = 1)\nplot(1:12, monthly, type = "l", lwd = 2, col = "#2563EB", xaxt = "n", xlab = "", ylab = "",\n     main = "Revenue peaked in November")\naxis(1, at = 1:12, labels = month.abb)`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["axis", "lwd", "month.abb"],
          chartCheck: `.pbi_expect(par("bty") %in% c("l", "n"), 'Drop the full box: par(bty = "l") keeps only the left and bottom lines.')
.pbi_expect(par("las") == 1, "Make the axis labels upright: par(las = 1)")`,
        },
        hints: ['par(bty = "l", las = 1)', 'plot(1:12, monthly, type = "l", lwd = 2, xaxt = "n", xlab = "", ylab = "")', "axis(1, at = 1:12, labels = month.abb)"],
      }),
    ]),
    lesson("Colour, labels and the story", [
      concept(
        "One accent, labels on the bars",
        "Make every bar grey, then give the one that matters an accent colour: `cols <- ifelse(rev == max(rev), \"#2563EB\", \"grey75\")`.\n\n`barplot()` returns the position of each bar, so you can write the values right next to them with `text()`. `format(x, big.mark = \",\")` turns 29160 into 29,160. A reference line comes from `abline(v = 0)` (or `h =` for horizontal).",
        {
          analogy: "A highlighter pen. Highlight one sentence and it jumps off the page; highlight everything and the page is just yellow.",
          code: 'cols <- ifelse(rev == max(rev), "#2563EB", "grey75")\nb <- barplot(rev, horiz = TRUE, border = NA, col = cols)\ntext(rev, b, format(round(rev), big.mark = ","), pos = 4, xpd = TRUE)',
        },
      ),
      code({
        prompt: "Build a colour vector `cols`: **grey** (`\"grey75\"`) for every category except the **biggest**, which gets `\"#2563EB\"`. Use it in the barplot.",
        starter: `${CAT_REV}\nrev <- sort(rev)\n\ncols <- "#2563EB"\npar(las = 1, mar = c(3, 8, 3, 1))\nbarplot(rev, horiz = TRUE, border = NA, col = cols)`,
        solution: `${CAT_REV}\nrev <- sort(rev)\n\ncols <- ifelse(rev == max(rev), "#2563EB", "grey75")\npar(las = 1, mar = c(3, 8, 3, 1))\nbarplot(rev, horiz = TRUE, border = NA, col = cols, main = "Bikes bring in most of our revenue")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["barplot"],
          chartCheck: `${IS_GREY}.pbi_expect(length(cols) == length(rev), "Give cols one colour per bar: ifelse(rev == max(rev), accent, grey)")
.pbi_expect(sum(cols == cols[which.max(rev)]) == 1, "Only the biggest bar should get the accent colour.")
.pbi_expect(!.grey(cols[which.max(rev)]), "The highlighted bar needs a real colour, not grey.")
.pbi_expect(all(.grey(cols[-which.max(rev)])), 'Make the other bars grey, e.g. "grey75".')`,
        },
        hints: ['cols <- ifelse(rev == max(rev), "#2563EB", "grey75")'],
      }),
      code({
        prompt: "Label each bar with its value. Make `labs` the values **rounded with thousands separators** (`format(round(rev), big.mark = \",\")`), keep the bar positions that `barplot()` returns in `b`, and write the labels with `text(rev, b, labs, pos = 4, xpd = TRUE)`.",
        starter: `${PROD_REV}\nrev <- sort(rev)\n\nlabs <- rev\npar(las = 1, mar = c(3, 8, 3, 4))\nbarplot(rev, horiz = TRUE, border = NA, col = "#2563EB")`,
        solution: `${PROD_REV}\nrev <- sort(rev)\n\nlabs <- format(round(rev), big.mark = ",")\npar(las = 1, mar = c(3, 8, 3, 4))\nb <- barplot(rev, horiz = TRUE, border = NA, col = "#2563EB", xaxt = "n", main = "2024 revenue by product")\ntext(rev, b, labs, pos = 4, xpd = TRUE, cex = 0.85)`,
        check: {
          dataset: "Sales",
          runOnly: true,
          mustUse: ["text"],
          chartCheck: `.pbi_expect(exists("b") && length(b) == length(rev), "Keep the bar positions: b <- barplot(...)")
.pbi_expect(is.character(labs) && length(labs) == length(rev), 'Turn the values into text labels: labs <- format(round(rev), big.mark = ",")')
.pbi_expect(any(grepl(",", labs)), 'Add thousands separators with big.mark = ","')`,
        },
        hints: ['labs <- format(round(rev), big.mark = ",")', "b <- barplot(...) keeps the bar positions.", "text(rev, b, labs, pos = 4, xpd = TRUE)"],
      }),
      code({
        prompt: "`dataset` is Expenses and `var` is 2024 actual minus budget per account. Colour bars **over budget (positive) orange** `\"#C2410C\"` and the rest grey, and add a **zero line** with `abline(v = 0)`.",
        starter: `${VARIANCE}\n\ncols <- "grey75"\npar(las = 1, mar = c(3, 7, 3, 1))\nbarplot(var, horiz = TRUE, border = NA, col = cols)`,
        solution: `${VARIANCE}\n\ncols <- ifelse(var > 0, "#C2410C", "grey75")\npar(las = 1, mar = c(3, 7, 3, 1))\nbarplot(var, horiz = TRUE, border = NA, col = cols, main = "Marketing and bank fees ran over budget")\nabline(v = 0, col = "grey20")`,
        check: {
          dataset: "Expenses",
          runOnly: true,
          mustUse: ["abline"],
          chartCheck: `.pbi_expect(length(cols) == length(var), 'Give cols one colour per account: ifelse(var > 0, "#C2410C", "grey75")')
.pbi_expect(length(unique(cols[var > 0])) == 1 && length(unique(cols[var <= 0])) == 1 && cols[var > 0][1] != cols[var <= 0][1], "Colour by sign: one colour for over budget, another for the rest.")`,
        },
        hints: ['cols <- ifelse(var > 0, "#C2410C", "grey75")', 'abline(v = 0, col = "grey20") after the barplot.'],
      }),
      code({
        prompt: "`dataset` is CashTransactions; `bal` is the running cash balance and `days` its dates. Plot the balance, then **mark the lowest point**: find it with `which.min()`, draw it with `points()`, and label it with `text()` using a `big.mark` format.",
        starter: `${CASH}\n\nplot(days, bal, type = "l")`,
        solution: `${CASH}\nlow <- which.min(bal)\n\npar(bty = "l", las = 1, mar = c(3, 5, 3, 1))\nplot(days, bal, type = "l", col = "#2563EB", xlab = "", ylab = "", main = "Cash got tight in spring 2024")\npoints(days[low], bal[low], pch = 19, col = "#C2410C")\ntext(days[low], bal[low], paste("Low:", format(round(bal[low]), big.mark = ",")), pos = 2, cex = 0.85)`,
        check: {
          dataset: "CashTransactions",
          runOnly: true,
          mustUse: ["which.min", "points", "text", "big.mark"],
          chartCheck: `.pbi_expect(exists("low") && bal[low] == min(bal), "Store the position of the lowest balance: low <- which.min(bal)")
.pbi_expect(par("bty") %in% c("l", "n"), 'Drop the box: par(bty = "l")')`,
        },
        hints: ["low <- which.min(bal)", 'points(days[low], bal[low], pch = 19, col = "#C2410C")', 'text(days[low], bal[low], format(round(bal[low]), big.mark = ","), pos = 2)'],
      }),
      match("Match the setting to what it does", [
        ['bty = "l"', "Keep only the left and bottom axis lines"],
        ["las = 1", "Upright axis labels"],
        ["border = NA", "No outline on bars"],
        ["xpd = TRUE", "Let labels spill past the plot area"],
      ]),
      fill("Write 29160 as 29,160.", 'format(29160, ___ = ",")', ["big.mark"], "format(29160, big.mark = \",\") inserts the separator every three digits, giving \"29,160\". The result is text, so format numbers only for labels, after any calculations.", ["big.mark", "sep", "decimal.mark", "nsmall"]),
      mcq(
        "Your R visual looks fine in Power BI Desktop. Which package is the usual next step for polished R visuals, supported in the Power BI service too?",
        ["ggplot2", "shiny", "plotly only", "tcltk"],
        0,
        "ggplot2 is the standard for clean R charts and runs in the Power BI service. The ideas here (sort, grey + accent, direct labels) carry straight over to it.",
      ),
    ]),
  ]),
];
