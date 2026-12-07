import { arrange, buildCourse, code, concept, fill, lesson, match, mcq, unit } from "./types";
import { pythonBusinessUnits } from "./python-business";
import { pythonVisualUnits } from "./python-visuals";
import { pythonPredictUnits } from "./python-predict";
import { pythonExcelUnits } from "./python-excel";

export const python = buildCourse(
  {
    lang: "python",
    name: "Python",
    short: "PY",
    tagline: "pandas scripts in Power Query and Python visuals.",
    where: "Transform data → Run Python script, and the Py visual. Your data arrives as a pandas DataFrame named dataset.",
  },
  [
    unit("pandas & the dataset", "Read and select data the way Power BI hands it to Python.", [
      lesson("Meet the DataFrame", [
        concept(
          "dataset is a DataFrame",
          "In a **Run Python script** step, Power BI passes the previous step's table to you as a pandas **DataFrame** called `dataset`. Whatever DataFrames you create become tables you can pick as the next step.\n\nHere, `dataset` is the Sales table, and every practice table is also available by name (`Sales`, `Product`, `Customer`, `Date`, `Targets`, `RawOrders`). Put your answer in a variable called **result**.",
          {
            analogy: "dataset is a tray Power Query slides through a hatch to the Python kitchen. You cook, put the dish on a new tray (result), and slide it back.",
            code: "result = dataset.head(5)",
          },
        ),
        code({
          prompt: "Set `result` to the first 5 rows of dataset.",
          starter: "result = ",
          solution: "result = dataset.head(5)",
          check: { dataset: "Sales", ordered: true },
          hints: ["DataFrames have a .head(n) method."],
        }),
        code({
          prompt: "Set `result` to just the OrderID, Channel and Quantity columns of dataset.",
          starter: "result = dataset[]",
          solution: 'result = dataset[["OrderID", "Channel", "Quantity"]]',
          check: { dataset: "Sales" },
          hints: ['Pass a list of names: dataset[["A", "B"]]'],
        }),
        mcq("dataset['Quantity'] (single brackets) returns…", ["A DataFrame", "A Series (one column)", "A list", "A number"], 1, "One name → Series; a list of names in double brackets → DataFrame."),
        code({
          prompt: "Set `result` to the number of rows in dataset (a single number).",
          starter: "result = ",
          solution: "result = len(dataset)",
          check: { dataset: "Sales" },
          hints: ["len(dataset) or dataset.shape[0]"],
        }),
      ]),
      lesson("Filtering rows", [
        concept("Boolean masks", "`dataset[dataset[\"Quantity\"] >= 4]` keeps rows where the condition is True. Combine conditions with `&` (and) / `|` (or), wrapping each in parentheses.", {
          analogy: "A mask is a stencil with holes cut over the rows you want; only those rows show through.",
          code: 'result = dataset[(dataset["Channel"] == "Online") & (dataset["Quantity"] >= 4)]',
        }),
        code({
          prompt: "Set `result` to Sales rows where Channel is \"Store\".",
          starter: "result = ",
          solution: 'result = dataset[dataset["Channel"] == "Store"]',
          check: { dataset: "Sales" },
          hints: ['dataset[dataset["Channel"] == "Store"]'],
        }),
        code({
          prompt: "Set `result` to Sales rows with Quantity ≥ 4 **and** Discount > 0.",
          starter: "result = ",
          solution: 'result = dataset[(dataset["Quantity"] >= 4) & (dataset["Discount"] > 0)]',
          check: { dataset: "Sales" },
          hints: ["Wrap each condition in parentheses and join with &."],
        }),
        mcq("Why does `dataset[dataset.Quantity >= 4 and dataset.Discount > 0]` fail?", ["Columns can't use dots", "Python's `and` doesn't work element-wise on Series — use &", "Missing quotes", "Discount is text"], 1, "& compares row by row; `and` tries to turn a whole column into one True/False."),
        code({
          prompt: "Product is available as `Product`. Set `result` to products in Bikes or Clothing (use .isin).",
          starter: "result = ",
          solution: 'result = Product[Product["Category"].isin(["Bikes", "Clothing"])]',
          check: { dataset: "Product" },
          hints: ['Product["Category"].isin([...])'],
        }),
      ]),
    ]),
    unit("New columns & cleaning", "Compute columns and fix messy text.", [
      lesson("Adding columns", [
        concept("Vectorised maths", "`dataset[\"Revenue\"] = dataset[\"Quantity\"] * dataset[\"UnitPrice\"]` computes the whole column at once — no loop needed.", {
          analogy: "Like typing a formula once in an Excel column and having it fill all the way down instantly.",
          code: 'df = dataset.copy()\ndf["Revenue"] = df["Quantity"] * df["UnitPrice"]\nresult = df[["OrderID", "Revenue"]]',
        }),
        code({
          prompt: "Add **Revenue** = Quantity × UnitPrice, and set `result` to OrderID and Revenue.",
          starter: "df = dataset.copy()\n\nresult = ",
          solution: 'df = dataset.copy()\ndf["Revenue"] = df["Quantity"] * df["UnitPrice"]\nresult = df[["OrderID", "Revenue"]]',
          check: { dataset: "Sales" },
          hints: ['df["Revenue"] = df["Quantity"] * df["UnitPrice"]'],
        }),
        code({
          prompt: 'Add **Size** = "Bulk" when Quantity ≥ 3 else "Single" (use numpy np.where). Set `result` to OrderID and Size.',
          starter: "import numpy as np\ndf = dataset.copy()\n\nresult = ",
          solution: 'import numpy as np\ndf = dataset.copy()\ndf["Size"] = np.where(df["Quantity"] >= 3, "Bulk", "Single")\nresult = df[["OrderID", "Size"]]',
          check: { dataset: "Sales", mustUse: ["np.where"] },
          hints: ["np.where(condition, value_if_true, value_if_false)"],
        }),
        code({
          prompt: "From Product, add **Margin %** = (UnitPrice − UnitCost) / UnitPrice rounded to 3 decimals. Set `result` to Product and Margin %.",
          starter: "df = Product.copy()\n\nresult = ",
          solution: 'df = Product.copy()\ndf["Margin %"] = ((df["UnitPrice"] - df["UnitCost"]) / df["UnitPrice"]).round(3)\nresult = df[["Product", "Margin %"]]',
          check: { dataset: "Product" },
          hints: ["Use .round(3) on the computed Series."],
        }),
      ]),
      lesson("Cleaning text and numbers", [
        concept("The .str accessor", "`df[\"CustomerName\"].str.strip().str.title()` cleans every value. `pd.to_numeric(s.str.replace(\",\", \"\"), errors=\"coerce\")` turns text amounts into numbers and bad ones into NaN.", {
          code: 'import pandas as pd\ndf = RawOrders.copy()\ndf["CustomerName"] = df["CustomerName"].str.strip().str.title()',
        }),
        code({
          prompt: "Clean RawOrders: strip + title-case CustomerName, strip + upper-case OrderRef. Set `result` to the cleaned DataFrame.",
          starter: "df = RawOrders.copy()\n\nresult = df",
          solution: 'df = RawOrders.copy()\ndf["CustomerName"] = df["CustomerName"].str.strip().str.title()\ndf["OrderRef"] = df["OrderRef"].str.strip().str.upper()\nresult = df',
          check: { dataset: "RawOrders" },
          hints: ["Chain .str.strip() then .str.title() / .str.upper()."],
        }),
        code({
          prompt: "Convert RawOrders Amount to numbers (\"1,200\" → 1200, bad values → NaN), forward-fill Region, and drop rows without an Amount. Set `result`.",
          starter: "import pandas as pd\ndf = RawOrders.copy()\n\nresult = df",
          solution: 'import pandas as pd\ndf = RawOrders.copy()\ndf["Amount"] = pd.to_numeric(df["Amount"].str.replace(",", ""), errors="coerce")\ndf["Region"] = df["Region"].ffill()\nresult = df.dropna(subset=["Amount"])',
          check: { dataset: "RawOrders" },
          hints: ['pd.to_numeric(..., errors="coerce")', 'df["Region"].ffill()', 'df.dropna(subset=["Amount"])'],
        }),
        match("Match the pandas method to its Power Query twin.", [
          [".ffill()", "Fill Down"],
          [".str.strip()", "Text.Trim"],
          [".dropna()", "Remove nulls"],
          [".rename(columns=…)", "Rename columns"],
        ]),
      ]),
    ]),
    unit("groupby & aggregation", "Summaries, sorting and top N.", [
      lesson("groupby basics", [
        concept(
          "Split → apply → combine",
          "`dataset.groupby(\"Channel\", as_index=False)[\"Quantity\"].sum()` splits rows by channel, sums each group, and combines the results into a table.",
          {
            analogy: "Same envelope trick again: sort receipts by shop (split), total each envelope (apply), list the totals (combine).",
            code: 'result = dataset.groupby("Channel", as_index=False)["Quantity"].sum()',
          },
        ),
        code({
          prompt: "Set `result` to total Quantity per Channel (columns Channel, Quantity).",
          starter: "result = ",
          solution: 'result = dataset.groupby("Channel", as_index=False)["Quantity"].sum()',
          check: { dataset: "Sales", mustUse: ["groupby"] },
          hints: ['dataset.groupby("Channel", as_index=False)["Quantity"].sum()'],
        }),
        code({
          prompt: "Using named aggregation, set `result` to one row per Channel with **Lines** (count of OrderID) and **Units** (sum of Quantity).",
          starter: 'result = dataset.groupby("Channel", as_index=False).agg(\n    \n)',
          solution: 'result = dataset.groupby("Channel", as_index=False).agg(\n    Lines=("OrderID", "count"),\n    Units=("Quantity", "sum"),\n)',
          check: { dataset: "Sales" },
          hints: ['Lines=("OrderID", "count")'],
        }),
        fill("Average price per category.", 'Product.___("Category", as_index=False)["UnitPrice"].___()', ["groupby", "mean"], "groupby(\"Category\", as_index=False) splits the rows by category (keeping Category as a column), [\"UnitPrice\"] picks the column, and .mean() averages it, like SQL's SELECT Category, AVG(UnitPrice) \u2026 GROUP BY Category.", ["groupby", "mean", "sum", "pivot", "avg"]),
      ]),
      lesson("Sorting and top N", [
        code({
          prompt: "Set `result` to the 3 most expensive products (all Product columns), most expensive first.",
          starter: "result = ",
          solution: 'result = Product.sort_values("UnitPrice", ascending=False).head(3)',
          check: { dataset: "Product", ordered: true },
          hints: ['sort_values("UnitPrice", ascending=False).head(3)'],
        }),
        code({
          prompt: "Set `result` to Revenue (Quantity × UnitPrice) per CustomerKey, top 5, highest first. Columns: CustomerKey, Revenue.",
          starter: "df = dataset.copy()\n\nresult = ",
          solution: 'df = dataset.copy()\ndf["Revenue"] = df["Quantity"] * df["UnitPrice"]\nresult = df.groupby("CustomerKey", as_index=False)["Revenue"].sum().sort_values("Revenue", ascending=False).head(5)',
          check: { dataset: "Sales", ordered: true },
          hints: ["Add Revenue, group, sum, sort, head."],
        }),
        arrange("Build the chain for units per product, sorted high to low.", ['dataset.groupby("ProductKey")', '["Quantity"]', ".sum()", ".sort_values(ascending=False)"], [".head()", ".mean()"], "The chain reads like a sentence: group by product → take Quantity → add it up → sort largest first. Each step returns something the next method can work on, just like Applied Steps."),
      ]),
    ]),
    unit("Merging & reshaping", "Join tables, pivot and melt.", [
      lesson("merge", [
        concept("pd.merge", "`dataset.merge(Product, on=\"ProductKey\", how=\"left\")` is a left join on a shared key — the pandas version of Merge Queries.", {
          code: 'df = dataset.merge(Product[["ProductKey", "Category"]], on="ProductKey", how="left")',
        }),
        code({
          prompt: "Merge Sales with Product (ProductKey, Category) and set `result` to total Quantity per Category (columns Category, Quantity).",
          starter: "df = dataset.merge(\n\nresult = ",
          solution: 'df = dataset.merge(Product[["ProductKey", "Category"]], on="ProductKey", how="left")\nresult = df.groupby("Category", as_index=False)["Quantity"].sum()',
          check: { dataset: "Sales", mustUse: ["merge"] },
          hints: ['merge(Product[["ProductKey", "Category"]], on="ProductKey", how="left")'],
        }),
        code({
          prompt: "Find products never sold: set `result` to the Product names (one column, Product) with no rows in Sales.",
          starter: "result = ",
          solution: 'result = Product[~Product["ProductKey"].isin(Sales["ProductKey"])][["Product"]]',
          check: { dataset: "Product" },
          hints: ["~ negates a mask: ~Product[\"ProductKey\"].isin(Sales[\"ProductKey\"])"],
        }),
      ]),
      lesson("pivot_table and melt", [
        concept("Wide and long", "`pivot_table(index=..., columns=..., values=..., aggfunc=\"sum\")` makes a matrix. `melt(id_vars=[...], var_name=..., value_name=...)` is Unpivot.", {
          analogy: "pivot is folding a long receipt into a grid; melt is unfolding the grid back into a strip.",
          code: 'result = Targets.melt(id_vars=["Category", "Year"], var_name="Quarter", value_name="Target")',
        }),
        code({
          prompt: "Unpivot Targets into Category, Year, Quarter, Target. Set `result`.",
          starter: "result = ",
          solution: 'result = Targets.melt(id_vars=["Category", "Year"], var_name="Quarter", value_name="Target")',
          check: { dataset: "Targets", mustUse: ["melt"] },
          hints: ['Targets.melt(id_vars=["Category", "Year"], var_name="Quarter", value_name="Target")'],
        }),
        code({
          prompt: "Set `result` to a pivot of total Quantity with ProductKey as rows and Channel (Online/Store) as columns, missing values filled with 0, index reset.",
          starter: "result = ",
          solution: 'result = dataset.pivot_table(index="ProductKey", columns="Channel", values="Quantity", aggfunc="sum", fill_value=0).reset_index()',
          check: { dataset: "Sales" },
          hints: ['pivot_table(index="ProductKey", columns="Channel", values="Quantity", aggfunc="sum", fill_value=0)'],
        }),
      ]),
    ]),
    unit("Dates & time series", "Years, months and rolling windows.", [
      lesson("The .dt accessor", [
        concept("Dates in pandas", "Date columns arrive as datetimes. `df[\"OrderDate\"].dt.year`, `.dt.month`, `.dt.day_name()` pull out parts.", {
          code: 'df = dataset.copy()\ndf["Year"] = df["OrderDate"].dt.year',
        }),
        code({
          prompt: "Set `result` to total Quantity per year: columns Year, Quantity.",
          starter: "df = dataset.copy()\n\nresult = ",
          solution: 'df = dataset.copy()\ndf["Year"] = df["OrderDate"].dt.year\nresult = df.groupby("Year", as_index=False)["Quantity"].sum()',
          check: { dataset: "Sales" },
          hints: ['df["Year"] = df["OrderDate"].dt.year'],
        }),
        code({
          prompt: "Set `result` to average shipping days (ShipDate − OrderDate in days) per Channel: columns Channel, ShipDays.",
          starter: "df = dataset.copy()\n\nresult = ",
          solution: 'df = dataset.copy()\ndf["ShipDays"] = (df["ShipDate"] - df["OrderDate"]).dt.days\nresult = df.groupby("Channel", as_index=False)["ShipDays"].mean()',
          check: { dataset: "Sales" },
          hints: ["Subtracting dates gives a timedelta; .dt.days converts it."],
        }),
      ]),
      lesson("Monthly trends and rolling", [
        code({
          prompt: "For 2024, set `result` to Units per month (columns Month (1–12), Units), sorted by month.",
          starter: "df = dataset.copy()\n\nresult = ",
          solution: 'df = dataset.copy()\ndf = df[df["OrderDate"].dt.year == 2024]\ndf["Month"] = df["OrderDate"].dt.month\nresult = df.groupby("Month", as_index=False)["Quantity"].sum().rename(columns={"Quantity": "Units"}).sort_values("Month")',
          check: { dataset: "Sales", ordered: true },
          hints: ["Filter 2024, add Month, group, rename, sort."],
        }),
        code({
          prompt: "Extend that: add **Rolling3** = 3-month rolling sum of Units (min_periods=1). Set `result` to Month, Units, Rolling3.",
          starter: 'df = dataset.copy()\ndf = df[df["OrderDate"].dt.year == 2024]\ndf["Month"] = df["OrderDate"].dt.month\nm = df.groupby("Month", as_index=False)["Quantity"].sum().rename(columns={"Quantity": "Units"}).sort_values("Month")\n\nresult = m',
          solution: 'df = dataset.copy()\ndf = df[df["OrderDate"].dt.year == 2024]\ndf["Month"] = df["OrderDate"].dt.month\nm = df.groupby("Month", as_index=False)["Quantity"].sum().rename(columns={"Quantity": "Units"}).sort_values("Month")\nm["Rolling3"] = m["Units"].rolling(3, min_periods=1).sum()\nresult = m',
          check: { dataset: "Sales", ordered: true, mustUse: ["rolling"] },
          hints: ['m["Units"].rolling(3, min_periods=1).sum()'],
        }),
        mcq("A Python visual in Power BI receives `dataset` with…", ["All rows of the source table", "Only the fields you dragged in, with duplicate rows removed", "A random sample", "Only numeric columns"], 1, "Power BI de-duplicates the selected fields. Add a unique ID field if you need every row."),
      ]),
    ]),
    unit("Python visuals", "Draw charts with matplotlib the way a Py visual does.", [
      lesson("Your first chart", [
        concept(
          "matplotlib in a Py visual",
          "A Python visual runs your script and shows whatever matplotlib draws. Build the data with pandas, then `plt.bar(x, y)` and `plt.title(...)`. Here the chart appears below the editor.",
          {
            analogy: "pandas prepares the ingredients; matplotlib plates the dish.",
            code: 'import matplotlib.pyplot as plt\nunits = dataset.groupby("Channel")["Quantity"].sum()\nplt.bar(units.index, units.values)\nplt.title("Units by channel")',
          },
        ),
        code({
          prompt: "Draw a bar chart of total Quantity per Channel with the title \"Units by channel\". (Graded on running and using plt.bar.)",
          starter: "import matplotlib.pyplot as plt\n\n",
          solution: 'import matplotlib.pyplot as plt\nunits = dataset.groupby("Channel")["Quantity"].sum()\nplt.bar(units.index, units.values)\nplt.title("Units by channel")',
          check: { dataset: "Sales", runOnly: true, mustUse: ["plt.bar"] },
          hints: ["Group, then plt.bar(index, values)."],
        }),
        code({
          prompt: "Draw a line chart of monthly Units in 2024 (plt.plot), with axis labels. Graded on running and using plt.plot.",
          starter: "import matplotlib.pyplot as plt\ndf = dataset[dataset[\"OrderDate\"].dt.year == 2024]\n",
          solution: 'import matplotlib.pyplot as plt\ndf = dataset[dataset["OrderDate"].dt.year == 2024]\nm = df.groupby(df["OrderDate"].dt.month)["Quantity"].sum()\nplt.plot(m.index, m.values, marker="o")\nplt.xlabel("Month")\nplt.ylabel("Units")',
          check: { dataset: "Sales", runOnly: true, mustUse: ["plt.plot"] },
          hints: ["Group by the month, then plt.plot."],
        }),
        mcq("Which is a real limitation of Python visuals in the Power BI service?", ["They can't use pandas", "They need a supported runtime/packages and have time and size limits", "They only show text", "They can't be filtered"], 1, "The service runs a fixed set of packages with timeouts; heavy scripts belong in Power Query or upstream."),
      ]),
    ]),
    ...pythonBusinessUnits,
    ...pythonVisualUnits,
    ...pythonPredictUnits,
    ...pythonExcelUnits,
  ],
);
