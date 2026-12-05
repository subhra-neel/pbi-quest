import { arrange, buildCourse, code, concept, fill, lesson, match, mcq, unit } from "./types";
import { rBusinessUnits } from "./r-business";
import { rVisualUnits } from "./r-visuals";
import { rGgplotUnits } from "./r-ggplot";
import { rPredictUnits } from "./r-predict";

export const r = buildCourse(
  {
    lang: "r",
    name: "R",
    short: "R",
    tagline: "R scripts in Power Query and R visuals, with base R.",
    where: "Transform data → Run R script, and the R visual. Your data arrives as a data.frame named dataset.",
  },
  [
    unit("R basics & data frames", "Vectors, data frames and the dataset Power BI gives you.", [
      lesson("Vectors and data frames", [
        concept(
          "Everything is a vector",
          "In R, `c(4, 8, 15)` makes a **vector**; maths works on the whole vector at once (`c(1,2,3) * 2` is `2 4 6`). A **data.frame** is a set of equal-length vectors side by side — a table.\n\nIn **Run R script**, Power BI passes the previous step as a data.frame named `dataset`. Here it's the Sales table; every practice table also exists by name (`Sales`, `Product`, …). Put your answer in **result**.",
          {
            analogy: "A vector is one column on a spreadsheet; a data.frame is the whole sheet; dataset is the sheet Power Query emailed you.",
            code: "result <- head(dataset, 5)",
          },
        ),
        code({
          prompt: "Set `result` to the first 5 rows of dataset.",
          starter: "result <- ",
          solution: "result <- head(dataset, 5)",
          check: { dataset: "Sales", ordered: true },
          hints: ["head(data, n)"],
        }),
        code({
          prompt: "Set `result` to the number of rows in dataset.",
          starter: "result <- ",
          solution: "result <- nrow(dataset)",
          check: { dataset: "Sales" },
          hints: ["nrow()"],
        }),
        mcq("What does `dataset$Quantity` return?", ["A data.frame", "The Quantity column as a vector", "The column name", "The first value"], 1, "dataset$Quantity pulls one column out of the data frame as a plain vector of numbers, ready for sum(), mean() or a chart. dataset[\"Quantity\"] would instead return a one-column data frame."),
        code({
          prompt: "Set `result` to the total of the Quantity column.",
          starter: "result <- ",
          solution: "result <- sum(dataset$Quantity)",
          check: { dataset: "Sales" },
          hints: ["sum(dataset$Quantity)"],
        }),
      ]),
      lesson("Selecting rows and columns", [
        concept("df[rows, columns]", "Square brackets take **rows, columns**: `dataset[dataset$Quantity >= 4, c(\"OrderID\", \"Quantity\")]`. Leave a side empty to mean 'all'.", {
          analogy: "df[rows, cols] is like map coordinates: first say which rows (latitude), then which columns (longitude).",
          code: 'result <- dataset[dataset$Channel == "Store", ]',
        }),
        code({
          prompt: "Set `result` to the OrderID, Channel and Quantity columns of dataset.",
          starter: "result <- dataset[, ]",
          solution: 'result <- dataset[, c("OrderID", "Channel", "Quantity")]',
          check: { dataset: "Sales" },
          hints: ['Put c("OrderID", "Channel", "Quantity") after the comma.'],
        }),
        code({
          prompt: "Set `result` to Sales rows where Channel is \"Online\" and Quantity ≥ 4.",
          starter: "result <- ",
          solution: 'result <- dataset[dataset$Channel == "Online" & dataset$Quantity >= 4, ]',
          check: { dataset: "Sales" },
          hints: ["Combine conditions with &. Don't forget the trailing comma for 'all columns'."],
        }),
        code({
          prompt: "Using `subset()`, set `result` to Product rows in the Bikes category with columns Product and UnitPrice.",
          starter: "result <- subset(Product, )",
          solution: 'result <- subset(Product, Category == "Bikes", select = c(Product, UnitPrice))',
          check: { dataset: "Product", mustUse: ["subset"] },
          hints: ['subset(data, condition, select = c(col1, col2))'],
        }),
        fill("Keep rows where Country is India or UK.", 'result <- Customer[Customer$Country ___ c("India", "UK"), ]', ["%in%"], "%in% checks each value against a list and returns TRUE or FALSE, like SQL's IN. Customer$Country == c(\"India\", \"UK\") looks similar but compares position by position, which silently gives wrong rows.", ["%in%", "==", "in", "%like%"]),
      ]),
    ]),
    unit("New columns & conditions", "Compute and classify.", [
      lesson("Adding columns", [
        concept("df$new <- …", "Assigning to a new name adds a column: `df$Revenue <- df$Quantity * df$UnitPrice`. `ifelse(cond, yes, no)` works element by element.", {
          code: 'df <- dataset\ndf$Revenue <- df$Quantity * df$UnitPrice\nresult <- df[, c("OrderID", "Revenue")]',
        }),
        code({
          prompt: "Add **Revenue** = Quantity × UnitPrice and set `result` to OrderID and Revenue.",
          starter: "df <- dataset\n\nresult <- ",
          solution: 'df <- dataset\ndf$Revenue <- df$Quantity * df$UnitPrice\nresult <- df[, c("OrderID", "Revenue")]',
          check: { dataset: "Sales" },
          hints: ["df$Revenue <- df$Quantity * df$UnitPrice"],
        }),
        code({
          prompt: 'Add **Size** = "Bulk" when Quantity ≥ 3 else "Single" (ifelse). Set `result` to OrderID and Size.',
          starter: "df <- dataset\n\nresult <- ",
          solution: 'df <- dataset\ndf$Size <- ifelse(df$Quantity >= 3, "Bulk", "Single")\nresult <- df[, c("OrderID", "Size")]',
          check: { dataset: "Sales", mustUse: ["ifelse"] },
          hints: ['ifelse(df$Quantity >= 3, "Bulk", "Single")'],
        }),
        code({
          prompt: "From Product add **Margin** = UnitPrice − UnitCost; set `result` to Product and Margin.",
          starter: "df <- Product\n\nresult <- ",
          solution: 'df <- Product\ndf$Margin <- df$UnitPrice - df$UnitCost\nresult <- df[, c("Product", "Margin")]',
          check: { dataset: "Product" },
          hints: ["Same pattern as Revenue."],
        }),
      ]),
      lesson("Cleaning text", [
        concept("trimws, toupper, gsub", "`trimws()` strips spaces, `toupper()` / `tolower()` change case, `gsub(\",\", \"\", x)` replaces text. `as.numeric()` converts — bad values become NA (with a warning).", {
          code: 'df <- RawOrders\ndf$OrderRef <- toupper(trimws(df$OrderRef))',
        }),
        code({
          prompt: "Clean RawOrders: trim and upper-case OrderRef. Set `result` to the cleaned data frame.",
          starter: "df <- RawOrders\n\nresult <- df",
          solution: "df <- RawOrders\ndf$OrderRef <- toupper(trimws(df$OrderRef))\nresult <- df",
          check: { dataset: "RawOrders" },
          hints: ["toupper(trimws(df$OrderRef))"],
        }),
        code({
          prompt: "Convert RawOrders Amount to numbers (remove commas first; bad values become NA), then keep only rows with an Amount. Set `result`.",
          starter: "df <- RawOrders\n\nresult <- df",
          solution: 'df <- RawOrders\ndf$Amount <- suppressWarnings(as.numeric(gsub(",", "", df$Amount)))\nresult <- df[!is.na(df$Amount), ]',
          check: { dataset: "RawOrders" },
          hints: ['as.numeric(gsub(",", "", df$Amount))', "Keep rows with !is.na(df$Amount)."],
        }),
        match("Match the R function to its Power Query twin.", [
          ["trimws()", "Text.Trim"],
          ["toupper()", "Text.Upper"],
          ["gsub()", "Text.Replace"],
          ["as.numeric()", "Number.From"],
        ]),
      ]),
    ]),
    unit("Grouping & sorting", "aggregate(), tapply() and order().", [
      lesson("aggregate()", [
        concept(
          "Formula syntax",
          "`aggregate(Quantity ~ Channel, data = dataset, FUN = sum)` reads as *Quantity by Channel, summed*. Put several grouping columns on the right: `Quantity ~ Channel + CustomerKey`.",
          {
            analogy: "The ~ is 'grouped by': value ~ groups. It's the envelope trick once more, written as a sentence.",
            code: "result <- aggregate(Quantity ~ Channel, data = dataset, FUN = sum)",
          },
        ),
        code({
          prompt: "Set `result` to total Quantity per Channel.",
          starter: "result <- ",
          solution: "result <- aggregate(Quantity ~ Channel, data = dataset, FUN = sum)",
          check: { dataset: "Sales", mustUse: ["aggregate"] },
          hints: ["aggregate(Quantity ~ Channel, data = dataset, FUN = sum)"],
        }),
        code({
          prompt: "Set `result` to average UnitPrice per Category from Product.",
          starter: "result <- ",
          solution: "result <- aggregate(UnitPrice ~ Category, data = Product, FUN = mean)",
          check: { dataset: "Product" },
          hints: ["FUN = mean"],
        }),
        code({
          prompt: "Set `result` to total Quantity by Channel and ProductKey.",
          starter: "result <- ",
          solution: "result <- aggregate(Quantity ~ Channel + ProductKey, data = dataset, FUN = sum)",
          check: { dataset: "Sales" },
          hints: ["Quantity ~ Channel + ProductKey"],
        }),
      ]),
      lesson("Sorting with order()", [
        concept("order()", "`df[order(df$UnitPrice, decreasing = TRUE), ]` sorts rows. `order()` returns row positions; the brackets then pick rows in that order.", {
          code: "result <- head(Product[order(Product$UnitPrice, decreasing = TRUE), ], 3)",
        }),
        code({
          prompt: "Set `result` to the 3 most expensive products (all columns), most expensive first.",
          starter: "result <- ",
          solution: "result <- head(Product[order(Product$UnitPrice, decreasing = TRUE), ], 3)",
          check: { dataset: "Product", ordered: true },
          hints: ["Sort with order(..., decreasing = TRUE), then head(…, 3)."],
        }),
        code({
          prompt: "Set `result` to Quantity per ProductKey (aggregate), sorted from highest to lowest Quantity.",
          starter: "q <- aggregate(Quantity ~ ProductKey, data = dataset, FUN = sum)\nresult <- ",
          solution: "q <- aggregate(Quantity ~ ProductKey, data = dataset, FUN = sum)\nresult <- q[order(q$Quantity, decreasing = TRUE), ]",
          check: { dataset: "Sales", ordered: true },
          hints: ["q[order(q$Quantity, decreasing = TRUE), ]"],
        }),
        arrange("Sort customers by Country, then name.", ["result <-", "Customer[", "order(Customer$Country, Customer$Customer)", ", ]"], ["decreasing = TRUE", "sort("], "order() returns the row positions in sorted order; putting it before the comma in df[ , ] reorders the rows. With two keys, the second (Customer) only breaks ties within the first (Country), like sorting a phone book by city, then by name."),
      ]),
    ]),
    unit("Merging & dates", "Join data frames and work with dates.", [
      lesson("merge()", [
        concept("merge(x, y, by = …)", "`merge(dataset, Product, by = \"ProductKey\")` joins on a shared key. Add `all.x = TRUE` for a left join.", {
          code: 'm <- merge(dataset, Product[, c("ProductKey", "Category")], by = "ProductKey")',
        }),
        code({
          prompt: "Merge Sales with Product (ProductKey, Category) and set `result` to total Quantity per Category.",
          starter: "m <- merge(\nresult <- ",
          solution: 'm <- merge(dataset, Product[, c("ProductKey", "Category")], by = "ProductKey")\nresult <- aggregate(Quantity ~ Category, data = m, FUN = sum)',
          check: { dataset: "Sales", mustUse: ["merge"] },
          hints: ["merge, then aggregate."],
        }),
        code({
          prompt: "Set `result` to the names of products never sold (a data frame with one column, Product).",
          starter: "result <- ",
          solution: 'result <- Product[!(Product$ProductKey %in% Sales$ProductKey), "Product", drop = FALSE]',
          check: { dataset: "Product" },
          hints: ["!(Product$ProductKey %in% Sales$ProductKey)", 'Use drop = FALSE to keep a data frame.'],
        }),
      ]),
      lesson("Dates", [
        concept("Date columns", "Dates arrive as `Date` objects. `format(d, \"%Y\")` gives the year as text; `as.numeric(format(d, \"%m\"))` the month number; subtracting dates gives days.", {
          code: 'df <- dataset\ndf$Year <- as.numeric(format(df$OrderDate, "%Y"))',
        }),
        code({
          prompt: "Set `result` to total Quantity per Year (a numeric Year column).",
          starter: "df <- dataset\n\nresult <- ",
          solution: 'df <- dataset\ndf$Year <- as.numeric(format(df$OrderDate, "%Y"))\nresult <- aggregate(Quantity ~ Year, data = df, FUN = sum)',
          check: { dataset: "Sales" },
          hints: ['as.numeric(format(df$OrderDate, "%Y"))'],
        }),
        code({
          prompt: "Set `result` to average shipping days (ShipDate − OrderDate) per Channel, in a column named ShipDays.",
          starter: "df <- dataset\n\nresult <- ",
          solution: "df <- dataset\ndf$ShipDays <- as.numeric(df$ShipDate - df$OrderDate)\nresult <- aggregate(ShipDays ~ Channel, data = df, FUN = mean)",
          check: { dataset: "Sales" },
          hints: ["as.numeric(df$ShipDate - df$OrderDate)"],
        }),
        mcq("An R visual's `dataset` contains…", ["Every source row", "The fields you added, with duplicate rows removed", "Only measures", "A sample of 1000 rows"], 1, "Like Python visuals, R visuals de-duplicate. Include a unique key to keep every row."),
      ]),
    ]),
    unit("R visuals", "Charts with base R graphics.", [
      lesson("barplot and plot", [
        concept(
          "Base graphics",
          "An R visual shows whatever the script draws. `barplot(heights, names.arg = labels)` makes bars; `plot(x, y, type = \"l\")` makes a line.",
          {
            analogy: "Base R graphics are a pen on paper: each call adds ink (bars, lines, titles) to the same page.",
            code: 'q <- aggregate(Quantity ~ Channel, data = dataset, FUN = sum)\nbarplot(q$Quantity, names.arg = q$Channel, main = "Units by channel")',
          },
        ),
        code({
          prompt: "Draw a barplot of total Quantity per Channel with the title \"Units by channel\". (Graded on running and using barplot.)",
          starter: "q <- aggregate(Quantity ~ Channel, data = dataset, FUN = sum)\n",
          solution: 'q <- aggregate(Quantity ~ Channel, data = dataset, FUN = sum)\nbarplot(q$Quantity, names.arg = q$Channel, main = "Units by channel")',
          check: { dataset: "Sales", runOnly: true, mustUse: ["barplot"] },
          hints: ["barplot(heights, names.arg = labels, main = title)"],
        }),
        code({
          prompt: "Draw a line chart of 2024 Units by month with plot(..., type = \"l\"). Graded on running and using plot.",
          starter: 'df <- dataset[format(dataset$OrderDate, "%Y") == "2024", ]\ndf$Month <- as.numeric(format(df$OrderDate, "%m"))\n',
          solution: 'df <- dataset[format(dataset$OrderDate, "%Y") == "2024", ]\ndf$Month <- as.numeric(format(df$OrderDate, "%m"))\nm <- aggregate(Quantity ~ Month, data = df, FUN = sum)\nplot(m$Month, m$Quantity, type = "l", xlab = "Month", ylab = "Units")',
          check: { dataset: "Sales", runOnly: true, mustUse: ["plot"] },
          hints: ["aggregate by Month, then plot(m$Month, m$Quantity, type = \"l\")."],
        }),
        mcq("When is an R/Python visual the right choice over a native Power BI visual?", ["Always", "For statistical charts native visuals can't draw (e.g. density, regression diagnostics)", "For simple bar charts", "For faster reports"], 1, "Native visuals are faster, interactive and cross-filter; script visuals are for specialised statistics."),
      ]),
    ]),
    ...rBusinessUnits,
    ...rVisualUnits,
    ...rGgplotUnits,
    ...rPredictUnits,
  ],
);
