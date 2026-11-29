import { code, concept, lesson, mcq, unit } from "./types";

/*
 * Predictive analytics with base R: lm() trends and forecasts, model
 * comparison with R², and z-score anomaly flags with ave().
 */

const MONTHLY = `dataset$Revenue <- dataset$Quantity * dataset$UnitPrice * (1 - dataset$Discount)
dataset$Month <- format(dataset$OrderDate, "%Y-%m")
m <- aggregate(Revenue ~ Month, data = dataset, FUN = sum)
m$t <- seq_len(nrow(m))   # 1..24`;

const FIT = "fit <- lm(Revenue ~ t, data = m)";

const LINES = `d <- merge(dataset, Product[, c("ProductKey", "UnitCost", "Category")], by = "ProductKey")
d$Profit <- d$Quantity * (d$UnitPrice * (1 - d$Discount) - d$UnitCost)`;

const EXP = `dataset$Month <- format(dataset$ExpenseDate, "%Y-%m")
me <- aggregate(Amount ~ Month + Account, data = dataset, FUN = sum)`;

export const rPredictUnits = [
  unit("Predictive analytics with R", "lm() trend lines and forecasts, comparing models with R², and z-score anomaly flags.", [
    lesson("Trends and forecasts with lm()", [
      concept(
        "Models in one line",
        "`lm(y ~ x, data = df)` fits a linear model. `coef(fit)` gives the intercept and slope, `summary(fit)$r.squared` how much of the variation it explains, and `predict(fit, newdata = …)` extends it to new values.\n\nThe formula `Revenue ~ t` reads \"revenue explained by t\". Add more terms with `+`.",
        {
          analogy: "A recipe card: you write the ingredients (the formula) and lm() works out the quantities (the coefficients) from past bakes.",
          code: "fit <- lm(Revenue ~ t, data = m)\ncoef(fit)\npredict(fit, newdata = data.frame(t = 25:30))",
        },
      ),
      code({
        prompt: "`m` has monthly net revenue and `t` = 1…24. Fit `lm(Revenue ~ t)` and set `result` to a data frame with **Slope** and **Intercept** (rounded to 2) and **R2** (rounded to 3).",
        starter: `${MONTHLY}\n\nresult <- data.frame(Slope = 0, Intercept = 0, R2 = 0)`,
        solution: `${MONTHLY}\n\n${FIT}\nresult <- data.frame(\n  Slope = round(coef(fit)[["t"]], 2),\n  Intercept = round(coef(fit)[["(Intercept)"]], 2),\n  R2 = round(summary(fit)$r.squared, 3)\n)`,
        check: { dataset: "Sales", mustUse: ["lm"] },
        hints: ["fit <- lm(Revenue ~ t, data = m)", 'coef(fit)[["t"]] is the slope; coef(fit)[["(Intercept)"]] the intercept.', "summary(fit)$r.squared"],
      }),
      code({
        prompt: "Forecast t = 25 to 30 (January to June 2025) with `predict()`. Return **t** and **Forecast** rounded to whole numbers.",
        starter: `${MONTHLY}\n${FIT}\n\nresult <- data.frame(t = 25:30, Forecast = NA)`,
        solution: `${MONTHLY}\n${FIT}\n\nfuture <- data.frame(t = 25:30)\nresult <- data.frame(t = future$t, Forecast = round(predict(fit, newdata = future), 0))`,
        check: { dataset: "Sales", mustUse: ["predict"] },
        hints: ["future <- data.frame(t = 25:30)", "predict(fit, newdata = future)"],
      }),
      mcq(
        "The trend line has R² = 0.71 on the 24 months it was fitted on. Is it ready to forecast with?",
        ["Yes, 0.71 is high", "Not yet: R² on the fitting data flatters the model. Test it on held-out months; here a straight line is about 26% off because it ignores seasonality", "No, R² must be 1", "Only if the slope is positive"],
        1,
        "In-sample fit and forecast accuracy are different questions. Judge a forecast on months it hasn't seen.",
      ),
    ]),
    lesson("Drivers and anomalies", [
      code({
        prompt: "`d` has one row per order line with **Profit**. Compare two models with R²: `Profit ~ Quantity + Discount`, and the same plus `Category`. Return **Model** (\"Quantity + Discount\", \"+ Category\") and **R2** rounded to 3.",
        starter: `${LINES}\n\nresult <- data.frame(Model = c("Quantity + Discount", "+ Category"), R2 = c(0, 0))`,
        solution: `${LINES}\n\nf1 <- lm(Profit ~ Quantity + Discount, data = d)\nf2 <- lm(Profit ~ Quantity + Discount + Category, data = d)\nresult <- data.frame(\n  Model = c("Quantity + Discount", "+ Category"),\n  R2 = round(c(summary(f1)$r.squared, summary(f2)$r.squared), 3)\n)`,
        check: { dataset: "Sales", mustUse: ["lm"] },
        hints: ["f2 <- lm(Profit ~ Quantity + Discount + Category, data = d)", "lm() turns a text column like Category into dummy variables for you."],
        explain: "About 0.04 versus 0.75: the product mix explains most of the profit.",
      }),
      concept(
        "z-scores per group with ave()",
        "`ave(x, group, FUN = f)` applies f within each group and returns one value per row, the base-R twin of pandas' groupby().transform(). Use it for a z-score per account: `(x - mean(x)) / sd(x)`.",
        {
          analogy: "Grading on a curve per class: a 70 is excellent in the hard class and ordinary in the easy one.",
          code: "me$z <- ave(me$Amount, me$Account, FUN = function(x) (x - mean(x)) / sd(x))",
        },
      ),
      code({
        prompt: "`dataset` is Expenses and `me` has monthly totals per Account. Add **z** with `ave()`, keep rows with |z| > 2.5, and set `result` to Month, Account, Amount and z rounded to 2.",
        starter: `${EXP}\n\nresult <- me`,
        solution: `${EXP}\n\nme$z <- ave(me$Amount, me$Account, FUN = function(x) (x - mean(x)) / sd(x))\nflagged <- me[abs(me$z) > 2.5, ]\nflagged$z <- round(flagged$z, 2)\nresult <- flagged[, c("Month", "Account", "Amount", "z")]`,
        check: { dataset: "Expenses", mustUse: ["ave"] },
        hints: ["me$z <- ave(me$Amount, me$Account, FUN = function(x) (x - mean(x)) / sd(x))", "me[abs(me$z) > 2.5, ]"],
        explain: "Marketing in November 2024 is the real outlier; the January Software flags are the annual licence.",
      }),
      mcq(
        "Which R function is the base-R equivalent of pandas' groupby().transform()?",
        ["aggregate()", "ave()", "merge()", "order()"],
        1,
        "aggregate() collapses groups to one row each; ave() keeps every row and returns a value computed within its group.",
      ),
    ]),
  ]),
];
