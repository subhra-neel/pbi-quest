import { code, concept, lesson, mcq, unit } from "./types";

/*
 * Predictive analytics with pandas + numpy (no extra packages, so it runs
 * the same in Pyodide and in a Power BI Python visual): trend forecasts with
 * a hold-out test, regression for profit drivers, z-score anomalies and RFM.
 */

const MONTHLY = `import numpy as np
import pandas as pd
df = dataset.copy()
df["Revenue"] = df["Quantity"] * df["UnitPrice"] * (1 - df["Discount"])
monthly = df.groupby(df["OrderDate"].dt.to_period("M"))["Revenue"].sum()
t = np.arange(1, len(monthly) + 1)   # 1..24 for Jan 2023..Dec 2024`;

const FIT = `slope, intercept = np.polyfit(t, monthly.values, 1)`;

const LINES = `import numpy as np
import pandas as pd
d = dataset.merge(Product[["ProductKey", "UnitCost", "Category"]], on="ProductKey")
d["Profit"] = d["Quantity"] * (d["UnitPrice"] * (1 - d["Discount"]) - d["UnitCost"])`;

const R2 = `def r_squared(X, y):
    coef, *_ = np.linalg.lstsq(X, y, rcond=None)
    pred = X @ coef
    return 1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum()`;

const EXP = `import pandas as pd
e = dataset.copy()
e["Month"] = e["ExpenseDate"].dt.to_period("M").astype(str)
me = e.groupby(["Month", "Account"], as_index=False)["Amount"].sum()`;

const RFM = `import numpy as np
import pandas as pd
s = dataset.merge(Customer[["CustomerKey", "Customer"]], on="CustomerKey")
s["Revenue"] = s["Quantity"] * s["UnitPrice"]
end = pd.Timestamp("2024-12-31")
rfm = s.groupby("Customer", as_index=False).agg(LastOrder=("OrderDate", "max"), Orders=("OrderID", "nunique"), Revenue=("Revenue", "sum"))
rfm["RecencyDays"] = (end - rfm["LastOrder"]).dt.days`;

export const pythonPredictUnits = [
  unit("Predictive analytics", "Trend forecasts with a hold-out test, regression for profit drivers, anomaly flags and RFM customer segments.", [
    lesson("Trend forecasting", [
      concept(
        "A line of best fit",
        "The simplest forecast is a straight trend line: `np.polyfit(t, y, 1)` finds the slope and intercept that fit the points best (least squares), where `t` is 1, 2, 3… for each month. Extend the line to future months to forecast.\n\nIt ignores seasonality and shocks, so always **test** it before trusting it.",
        {
          analogy: "Laying a ruler through a scatter of dots so it's as close as possible to all of them, then sliding your eye along the ruler past the last dot.",
          code: `${FIT}\nforecast = intercept + slope * np.arange(25, 31)`,
        },
      ),
      code({
        prompt: "`monthly` is net revenue per month (24 months) and `t` numbers them 1–24. Fit a straight line with `np.polyfit(t, monthly.values, 1)` and return `result` with **Slope** and **Intercept**, each rounded to 2 decimals.",
        starter: `${MONTHLY}\n\nresult = pd.DataFrame({"Slope": [0.0], "Intercept": [0.0]})`,
        solution: `${MONTHLY}\n\n${FIT}\nresult = pd.DataFrame({"Slope": [round(slope, 2)], "Intercept": [round(intercept, 2)]})`,
        check: { dataset: "Sales", mustUse: ["polyfit"] },
        hints: ["slope, intercept = np.polyfit(t, monthly.values, 1)", 'pd.DataFrame({"Slope": [round(slope, 2)], "Intercept": [round(intercept, 2)]})'],
        explain: "Revenue grows by about 437 a month on trend.",
      }),
      code({
        prompt: "Forecast the first six months of 2025 (t = 25…30) from the trend line. Return **Month** (\"2025-01\" … \"2025-06\") and **Forecast** rounded to whole numbers.",
        starter: `${MONTHLY}\n${FIT}\n\nresult = pd.DataFrame({"Month": [], "Forecast": []})`,
        solution: `${MONTHLY}\n${FIT}\n\nfuture_t = np.arange(25, 31)\nresult = pd.DataFrame({\n    "Month": pd.period_range("2025-01", periods=6, freq="M").astype(str),\n    "Forecast": (intercept + slope * future_t).round(0),\n})`,
        check: { dataset: "Sales" },
        hints: ["future_t = np.arange(25, 31)", "Forecast = intercept + slope * future_t", 'pd.period_range("2025-01", periods=6, freq="M").astype(str) gives the month labels.'],
      }),
      concept(
        "Test on data the model hasn't seen",
        "A model always fits the data it was trained on. To know how it forecasts, **hold out** the most recent months: fit on the first 18, predict the last 6, and compare. MAPE (mean absolute percentage error) says how far off it is on average.",
        {
          analogy: "Revising with last year's exam paper: you only learn whether you're ready when you try questions you haven't seen the answers to.",
          code: "train_fit = np.polyfit(t[:18], monthly.values[:18], 1)\npred = np.polyval(train_fit, t[18:])\nmape = np.mean(np.abs(monthly.values[18:] - pred) / monthly.values[18:])",
        },
      ),
      code({
        prompt: "Fit the trend on the first 18 months only, predict months 19–24 with `np.polyval`, and return `result` with **MAPE** (mean absolute percentage error) rounded to 3 decimals.",
        starter: `${MONTHLY}\n\nresult = pd.DataFrame({"MAPE": [0.0]})`,
        solution: `${MONTHLY}\n\ntrain_fit = np.polyfit(t[:18], monthly.values[:18], 1)\npred = np.polyval(train_fit, t[18:])\nactual = monthly.values[18:]\nmape = np.mean(np.abs(actual - pred) / actual)\nresult = pd.DataFrame({"MAPE": [round(mape, 3)]})`,
        check: { dataset: "Sales", mustUse: ["polyval"] },
        hints: ["train_fit = np.polyfit(t[:18], monthly.values[:18], 1)", "pred = np.polyval(train_fit, t[18:])", "mape = np.mean(np.abs(actual - pred) / actual)"],
        explain: "About 26% off on average. A straight line misses the seasonal peaks; it's a baseline to beat, not a plan to bet on.",
      }),
      mcq(
        "Your model's error on the training months is 5% but 26% on the held-out months. What does that tell you?",
        ["The model is excellent", "The training error flatters the model; expect roughly the hold-out error on real future months", "The hold-out months are wrong", "You should drop the hold-out test"],
        1,
        "Report the hold-out error. If it's too high, try seasonality (same month last year) or a richer model, and test again.",
      ),
    ]),
    lesson("What drives profit?", [
      concept(
        "Regression: how much each factor moves the result",
        "Linear regression fits `Profit ≈ b0 + b1×Quantity + b2×Discount + …`. Each coefficient says how much profit changes when that factor goes up by one, **holding the others fixed**. R² (0 to 1) says how much of the variation the model explains.\n\nWith numpy: build a matrix X with a column of 1s for the intercept, then `np.linalg.lstsq(X, y, rcond=None)`.",
        {
          analogy: "A recipe tasting: how much sweeter does the cake get per extra spoon of sugar, if you keep the flour and butter the same?",
          code: 'X = np.column_stack([np.ones(len(d)), d["Quantity"], d["Discount"]])\ncoef, *_ = np.linalg.lstsq(X, d["Profit"], rcond=None)',
        },
      ),
      code({
        prompt: "`d` has one row per order line with **Profit**. Regress Profit on Quantity and Discount (plus an intercept) with `np.linalg.lstsq`. Return **Feature** (Intercept, Quantity, Discount) and **Coefficient** rounded to 2.",
        starter: `${LINES}\n\nresult = pd.DataFrame({"Feature": ["Intercept", "Quantity", "Discount"], "Coefficient": [0.0, 0.0, 0.0]})`,
        solution: `${LINES}\n\nX = np.column_stack([np.ones(len(d)), d["Quantity"], d["Discount"]])\ncoef, *_ = np.linalg.lstsq(X, d["Profit"].values, rcond=None)\nresult = pd.DataFrame({"Feature": ["Intercept", "Quantity", "Discount"], "Coefficient": coef.round(2)})`,
        check: { dataset: "Sales", mustUse: ["lstsq"] },
        hints: ['X = np.column_stack([np.ones(len(d)), d["Quantity"], d["Discount"]])', 'coef, *_ = np.linalg.lstsq(X, d["Profit"].values, rcond=None)'],
      }),
      code({
        prompt: "That model explains very little. Compare R² for two models: **Quantity + Discount**, and the same **+ Category** (add dummy columns with `pd.get_dummies(d[\"Category\"], drop_first=True, dtype=float)`). Use the `r_squared` helper and return **Model** and **R2** rounded to 3.",
        starter: `${LINES}\n${R2}\n\nresult = pd.DataFrame({"Model": ["Quantity + Discount", "+ Category"], "R2": [0.0, 0.0]})`,
        solution: `${LINES}\n${R2}\n\ny = d["Profit"].values\nbase = np.column_stack([np.ones(len(d)), d["Quantity"], d["Discount"]])\ndummies = pd.get_dummies(d["Category"], drop_first=True, dtype=float).values\nwith_cat = np.column_stack([base, dummies])\nresult = pd.DataFrame({\n    "Model": ["Quantity + Discount", "+ Category"],\n    "R2": [round(r_squared(base, y), 3), round(r_squared(with_cat, y), 3)],\n})`,
        check: { dataset: "Sales", mustUse: ["get_dummies"] },
        hints: ['dummies = pd.get_dummies(d["Category"], drop_first=True, dtype=float).values', "with_cat = np.column_stack([base, dummies])", "r_squared(base, y) and r_squared(with_cat, y)"],
        explain: "R² jumps from about 0.04 to 0.75: what you sell drives profit far more than how many or the discount. A model is only as good as the factors you give it.",
      }),
      mcq(
        "Discount has a negative coefficient. Can you conclude that cutting discounts will raise profit by that amount?",
        ["Yes, regression proves cause and effect", "Not on its own: it's an association in historical data; discounts may be given for reasons that also affect profit. Test it (e.g. a pilot) before acting", "No, coefficients are random", "Only if R² is above 0.5"],
        1,
        "Regression describes patterns. Treat coefficients as hypotheses to test, especially before pricing decisions.",
      ),
    ]),
    lesson("Anomalies and customer segments", [
      concept(
        "z-scores flag the unusual",
        "A z-score says how many standard deviations a value is from its group's mean: `(x − mean) / std`. Values beyond ±2.5 are rare, worth a look. Compute it **within** each group (each account), since 1,000 is normal for Rent but huge for Bank fees.\n\n`groupby(\"Account\")[\"Amount\"].transform(lambda x: (x - x.mean()) / x.std())` keeps one z per row.",
        {
          analogy: "A smoke alarm tuned per room: steam is normal in the bathroom but suspicious in the bedroom.",
          code: 'me["z"] = me.groupby("Account")["Amount"].transform(lambda x: (x - x.mean()) / x.std())',
        },
      ),
      code({
        prompt: "`dataset` is Expenses and `me` has monthly totals per Account. Add **z** (z-score within each Account), keep rows where |z| > 2.5, and return Month, Account, Amount and z rounded to 2.",
        starter: `${EXP}\n\nresult = me`,
        solution: `${EXP}\n\nme["z"] = me.groupby("Account")["Amount"].transform(lambda x: (x - x.mean()) / x.std())\nflagged = me[me["z"].abs() > 2.5].copy()\nflagged["z"] = flagged["z"].round(2)\nresult = flagged[["Month", "Account", "Amount", "z"]]`,
        check: { dataset: "Expenses", mustUse: ["transform"] },
        hints: ['me.groupby("Account")["Amount"].transform(lambda x: (x - x.mean()) / x.std())', 'me[me["z"].abs() > 2.5]'],
        explain: "Four flags. Marketing in November 2024 is the real story; Software in January is the annual licence, expected every year. Anomaly detection finds candidates; business knowledge decides.",
      }),
      concept(
        "RFM segments",
        "RFM sorts customers by **Recency** (days since last order), **Frequency** (number of orders) and **Monetary** value (revenue). Simple rules turn it into actions: recent big spenders are champions, customers who've gone quiet are at risk.",
        { analogy: "A gym's front desk: who comes often, who spends on extras, and who hasn't been seen for two months and needs a call." },
      ),
      code({
        prompt: "`rfm` has Customer, Orders, Revenue and RecencyDays. Add **Segment**: \"At risk\" if RecencyDays > 45; otherwise \"Champion\" if Revenue is at least the 3rd-highest revenue; otherwise \"Loyal\". Return Customer, RecencyDays, Orders, Revenue and Segment, sorted by Revenue descending.",
        starter: `${RFM}\n\nresult = rfm[["Customer", "RecencyDays", "Orders", "Revenue"]]`,
        solution: `${RFM}\n\nthird = rfm["Revenue"].nlargest(3).min()\nrfm["Segment"] = np.where(rfm["RecencyDays"] > 45, "At risk", np.where(rfm["Revenue"] >= third, "Champion", "Loyal"))\nresult = rfm.sort_values("Revenue", ascending=False)[["Customer", "RecencyDays", "Orders", "Revenue", "Segment"]]`,
        check: { dataset: "Sales" },
        hints: ['third = rfm["Revenue"].nlargest(3).min()', 'np.where(rfm["RecencyDays"] > 45, "At risk", np.where(rfm["Revenue"] >= third, "Champion", "Loyal"))'],
        explain: "Asha Rao hasn't ordered since 1 November: the one customer to call.",
      }),
      mcq(
        "Why compute the z-score per Account rather than across all expenses at once?",
        ["It's faster", "Accounts have very different normal levels; one overall mean would flag every Rent payment and miss real spikes in small accounts", "pandas requires groupby", "It removes duplicates"],
        1,
        "Compare like with like. The same idea applies to stores, products or regions.",
      ),
    ]),
  ]),
];
