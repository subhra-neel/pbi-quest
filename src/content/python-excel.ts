/**
 * Python units: working with Excel.
 *
 * 1. Python with Excel files: pandas and openpyxl reading, cleaning, writing,
 *    formatting and charting real .xlsx files (the practice workbook and a
 *    deliberately messy monthly report are available by file name).
 * 2. Python in Excel (=PY): Excel's built-in Python. Exercises run like a PY
 *    cell (the last line is the cell's value) with an xl() stand-in over a
 *    practice workbook: every practice table as an Excel table (Sales[#All])
 *    and a Power Query connection (xl("Invoices")), plus an Inputs sheet.
 */
import { code, concept, fill, lesson, match, mcq, unit } from "./types";
import type { CheckSpec } from "@/lib/engines/types";

const py = (extra: Partial<CheckSpec> = {}): CheckSpec => ({ ...extra });
const cell = (extra: Partial<CheckSpec> = {}): CheckSpec => ({ pyExcel: true, ...extra });

const LOAD = `import pandas as pd

sales = pd.read_excel("pedal-and-co.xlsx", sheet_name="Sales")
product = pd.read_excel("pedal-and-co.xlsx", sheet_name="Product")`;

const NET24 = `${LOAD}

lines = sales.merge(product, on="ProductKey")
lines = lines[lines["OrderDate"].dt.year == 2024]
lines["NetRevenue"] = lines["Quantity"] * lines["UnitPrice_x"] * (1 - lines["Discount"])`;

const PYX_SALES = `sales = xl("Sales[#All]", headers=True)
product = xl("Product[#All]", headers=True)
lines = sales.merge(product, on="ProductKey", suffixes=("", "_list"))
lines["NetRevenue"] = lines["Quantity"] * lines["UnitPrice"] * (1 - lines["Discount"])`;

export const pythonExcelUnits = [
  // ======================================================================
  unit("Python with Excel files", "Read, clean, write and format real .xlsx files with pandas and openpyxl: the everyday automation behind monthly Excel reports.", [
    // ------------------------------------------------------------------ L1
    lesson("Reading workbooks with pandas", [
      concept(
        "A workbook is a cabinet of tables",
        "`pd.read_excel` turns a sheet into a DataFrame. The arguments you'll use most:\n\n- `sheet_name=\"Sales\"` picks one sheet by name (or by position, `0`). `sheet_name=None` reads **every** sheet into a dictionary of DataFrames, and a list reads just those.\n- `pd.ExcelFile(path).sheet_names` lists the sheets without reading them.\n- `usecols=[\"Product\", \"UnitPrice\"]` (or `\"A:C\"`) keeps only some columns; `nrows=` stops early.\n- Dates stored as real Excel dates arrive as datetimes; numbers arrive as numbers.\n\nIn these lessons two workbooks are ready to open by name: **pedal-and-co.xlsx** (one clean sheet per practice table, plus an About sheet) and **monthly-report.xlsx** (the messy kind people email around). Both are on the Dataset page if you want them in Excel too.",
        {
          analogy: "A filing cabinet: the workbook is the cabinet, each sheet a drawer, and read_excel pulls one drawer's folders out onto your desk as a neat table.",
          code: 'import pandas as pd\n\nxls = pd.ExcelFile("pedal-and-co.xlsx")\nprint(xls.sheet_names)\nsales = pd.read_excel(xls, sheet_name="Sales")',
          tip: "pandas uses the openpyxl library to read .xlsx files. On your own computer: pip install pandas openpyxl.",
        },
      ),
      code({
        prompt: "List the sheets in **pedal-and-co.xlsx**, leaving out the About sheet. Return `result` as a DataFrame with one column, **Sheet**.",
        starter: 'import pandas as pd\n\nxls = pd.ExcelFile("pedal-and-co.xlsx")\nresult = ___',
        solution: 'import pandas as pd\n\nxls = pd.ExcelFile("pedal-and-co.xlsx")\nresult = pd.DataFrame({"Sheet": [s for s in xls.sheet_names if s != "About"]})',
        check: py({ mustUse: ["ExcelFile"] }),
        hints: ["xls.sheet_names is a list of names.", 'Keep the ones that aren\'t "About": [s for s in xls.sheet_names if s != "About"]', 'Wrap it: pd.DataFrame({"Sheet": that_list})'],
      }),
      code({
        prompt: "Read only the **Product**, **Category** and **UnitPrice** columns of the Product sheet (usecols), and return the 5 most expensive products, highest price first.",
        starter: 'import pandas as pd\n\nproduct = pd.read_excel("pedal-and-co.xlsx", sheet_name="Product")\nresult = product',
        solution: 'import pandas as pd\n\nproduct = pd.read_excel("pedal-and-co.xlsx", sheet_name="Product", usecols=["Product", "Category", "UnitPrice"])\nresult = product.sort_values("UnitPrice", ascending=False).head(5)',
        check: py({ mustUse: ["usecols"] }),
        hints: ['usecols=["Product", "Category", "UnitPrice"]', 'sort_values("UnitPrice", ascending=False).head(5)'],
      }),
      code({
        prompt: "Read the **Sales** and **Product** sheets in one call (`sheet_name=[...]` gives a dictionary), join them on ProductKey, and return 2024 **net revenue** (Quantity × UnitPrice × (1 − Discount)) by Category, rounded to 2 decimals, largest first. Both sheets have a UnitPrice column, so the merge names them UnitPrice_x (Sales) and UnitPrice_y (Product): use the Sales one.",
        starter: 'import pandas as pd\n\nbook = pd.read_excel("pedal-and-co.xlsx", sheet_name=["Sales", "Product"])\nresult = book',
        solution: 'import pandas as pd\n\nbook = pd.read_excel("pedal-and-co.xlsx", sheet_name=["Sales", "Product"])\nlines = book["Sales"].merge(book["Product"], on="ProductKey")\nlines = lines[lines["OrderDate"].dt.year == 2024]\nlines["NetRevenue"] = lines["Quantity"] * lines["UnitPrice_x"] * (1 - lines["Discount"])\nresult = (lines.groupby("Category", as_index=False)["NetRevenue"].sum()\n          .round(2)\n          .sort_values("NetRevenue", ascending=False))',
        check: py({ mustUse: ["sheet_name"] }),
        hints: ['book["Sales"] and book["Product"] are DataFrames.', 'lines = book["Sales"].merge(book["Product"], on="ProductKey")', 'Filter lines["OrderDate"].dt.year == 2024, then groupby("Category").'],
        explain: "91,565.80 in total, the same Net Revenue 2024 the DAX labs use. Reconciling with a known figure is how you know the read and the join are right.",
      }),
      mcq(
        "What does `pd.read_excel(\"book.xlsx\", sheet_name=None)` return?",
        ["The first sheet", "A dictionary: sheet name → DataFrame, for every sheet", "An error, sheet_name is required", "A list of sheet names"],
        1,
        "None means \"all of them\". Loop over the dictionary to combine or check every sheet, e.g. pd.concat(book.values()) when the sheets share columns.",
      ),
    ]),

    // ------------------------------------------------------------------ L2
    lesson("Messy sheets: titles, totals and text numbers", [
      concept(
        "Real workbooks are made for eyes, not code",
        "**monthly-report.xlsx** looks like a typical export:\n\n- **Monthly report**: a title and a note above the header (the header is on row 4), a **Total** row, a footnote, and blank cells where there were no sales.\n- **Targets**: a table that starts at **B3**, under a title.\n- **Returns log**: typed by hand, so dates are text in day/month/year, numbers are text with thousands separators (\"1,250.00\"), and the same reason is spelt several ways.\n\nThe fixes:\n\n- `header=3` (0-based: row 4) or `skiprows=`; `nrows=` to stop before the Total row; `usecols=\"B:G\"` for a table that doesn't start in column A.\n- Drop **Total** rows. Left in, they double-count everything.\n- `melt` turns month columns into rows (the same idea as Unpivot in Power Query).\n- Text to numbers: `.str.replace(\",\", \"\").astype(float)`; text to dates: `pd.to_datetime(col, format=\"%d/%m/%Y\")`; tidy labels: `.str.strip().str.capitalize()`.",
        {
          analogy: "A printed restaurant menu: lovely to read, with headings, notes and a total at the bottom. To count dishes you first copy out just the rows that are dishes.",
          code: 'report = pd.read_excel("monthly-report.xlsx", sheet_name="Monthly report", header=3, nrows=4)',
        },
      ),
      code({
        prompt: "Read the **Monthly report** sheet so that row 4 is the header and only the 4 category rows come in (not the Total row or the footnote). Return **Category** and **Total**, largest total first.",
        starter: 'import pandas as pd\n\nreport = pd.read_excel("monthly-report.xlsx", sheet_name="Monthly report")\nresult = report',
        solution: 'import pandas as pd\n\nreport = pd.read_excel("monthly-report.xlsx", sheet_name="Monthly report", header=3, nrows=4)\nresult = report[["Category", "Total"]].sort_values("Total", ascending=False)',
        check: py({ mustUse: ["header"] }),
        hints: ["header counts from 0, so row 4 is header=3.", "nrows=4 reads just the four categories after the header.", 'report[["Category", "Total"]].sort_values("Total", ascending=False)'],
      }),
      code({
        prompt: "Unpivot the month columns (Jan … Dec) into rows: **Category**, **Month**, **Revenue**, and drop blank months. Then return, for each category, its **best month**: Category, Month and Revenue.",
        starter: 'import pandas as pd\n\nreport = pd.read_excel("monthly-report.xlsx", sheet_name="Monthly report", header=3, nrows=4)\nresult = report',
        solution: 'import pandas as pd\n\nreport = pd.read_excel("monthly-report.xlsx", sheet_name="Monthly report", header=3, nrows=4)\nmonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]\nlong = report.melt(id_vars="Category", value_vars=months, var_name="Month", value_name="Revenue").dropna(subset=["Revenue"])\nresult = long.loc[long.groupby("Category")["Revenue"].idxmax()]',
        check: py({ mustUse: ["melt"] }),
        hints: ['report.melt(id_vars="Category", value_vars=months, var_name="Month", value_name="Revenue")', "dropna(subset=[\"Revenue\"]) removes Components' empty February.", 'long.groupby("Category")["Revenue"].idxmax() gives the row of each maximum; pass it to long.loc[...].'],
        explain: "Bikes peaked in November (10,350), Components in December. Long data like this, one row per category and month, is what Power BI and pandas both want."
      }),
      code({
        prompt: "The **Targets** sheet has a title, a blank row and a table starting at **B3**. Read just the table (header on row 3, columns B to G), keep **2024**, add **Annual** = Q1 + Q2 + Q3 + Q4, and return Category and Annual, largest first.",
        starter: 'import pandas as pd\n\ntargets = pd.read_excel("monthly-report.xlsx", sheet_name="Targets")\nresult = targets',
        solution: 'import pandas as pd\n\ntargets = pd.read_excel("monthly-report.xlsx", sheet_name="Targets", header=2, usecols="B:G")\nt24 = targets[targets["Year"] == 2024].copy()\nt24["Annual"] = t24[["Q1", "Q2", "Q3", "Q4"]].sum(axis=1)\nresult = t24[["Category", "Annual"]].sort_values("Annual", ascending=False)',
        check: py({ mustUse: ["usecols"] }),
        hints: ['header=2, usecols="B:G"', 't24[["Q1", "Q2", "Q3", "Q4"]].sum(axis=1) adds across the row.'],
      }),
      code({
        prompt: "Clean the **Returns log**: read every column as text (`dtype=str`), turn **Refund** into a number, **Date** into a date (day/month/year), and tidy **Reason** (strip spaces, capitalise only the first letter). Return, per Reason, **Returns** (count) and **Refunds** (sum), largest refunds first.",
        starter: 'import pandas as pd\n\nreturns = pd.read_excel("monthly-report.xlsx", sheet_name="Returns log")\nresult = returns.groupby("Reason", as_index=False).size()',
        solution: 'import pandas as pd\n\nreturns = pd.read_excel("monthly-report.xlsx", sheet_name="Returns log", dtype=str)\nreturns["Refund"] = returns["Refund"].str.replace(",", "").astype(float)\nreturns["Date"] = pd.to_datetime(returns["Date"], format="%d/%m/%Y")\nreturns["Reason"] = returns["Reason"].str.strip().str.capitalize()\nresult = (returns.groupby("Reason", as_index=False)\n          .agg(Returns=("Refund", "size"), Refunds=("Refund", "sum"))\n          .sort_values("Refunds", ascending=False))',
        check: py({ mustUse: ["str.strip", "to_datetime"] }),
        hints: ['returns["Refund"].str.replace(",", "").astype(float)', 'pd.to_datetime(returns["Date"], format="%d/%m/%Y") reads 05/02/2024 as 5 February.', '.str.strip().str.capitalize() turns " damaged" and "DAMAGED" into "Damaged".'],
        explain: "Without the cleaning, \"Damaged\" is split across four spellings and the refunds can't be added up at all.",
      }),
      mcq(
        "You read a report sheet and the category totals come out exactly double. What's the most likely cause?",
        ["pandas reads numbers twice", "The sheet's Total row came in as if it were another category, so summing counts everything twice", "The sheet is protected", "Excel dates"],
        1,
        "Drop Total and subtotal rows (or stop reading before them with nrows) before you aggregate.",
      ),
      fill("Read text dates written day first, like 05/02/2024.", 'pd.to_datetime(df["Date"], format="___")', ["%d/%m/%Y"], "%d day, %m month, %Y four-digit year. Without a format, 05/02/2024 can be read as 2 May.", ["%d/%m/%Y", "%m/%d/%Y", "%Y-%m-%d", "dayfirst"]),
    ]),

    // ------------------------------------------------------------------ L3
    lesson("Writing Excel files with pandas", [
      concept(
        "From DataFrame to workbook",
        "- `df.to_excel(\"out.xlsx\", sheet_name=\"Summary\", index=False)` writes one sheet. `index=False` stops the row numbers being written as an extra column.\n- `with pd.ExcelWriter(\"out.xlsx\") as writer:` writes several sheets into one file: call `df.to_excel(writer, sheet_name=...)` for each. The file is saved when the `with` block ends.\n- `startrow=` / `startcol=` leave room for a title above the table.\n- Writing replaces an existing file of the same name, so write reports to a new name (e.g. with the month in it).\n- Read the file back to check it, the way you'd open a file before emailing it.",
        {
          analogy: "Printing on letterhead: pandas prints the table; the ExcelWriter is the printer that can put several pages into one envelope before sealing it.",
          code: 'with pd.ExcelWriter("summary.xlsx") as writer:\n    by_category.to_excel(writer, sheet_name="By category", index=False)\n    by_channel.to_excel(writer, sheet_name="By channel", index=False)',
        },
      ),
      code({
        prompt: "Write 2024 net revenue by Category (rounded to 2 decimals) to **summary.xlsx**, sheet **By category**, without the index. Then read that sheet back into `result`, to prove the file is right.",
        starter: `${NET24}\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nby_category.to_excel(___)\nresult = pd.read_excel("summary.xlsx", sheet_name="By category")`,
        solution: `${NET24}\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nby_category.to_excel("summary.xlsx", sheet_name="By category", index=False)\nresult = pd.read_excel("summary.xlsx", sheet_name="By category")`,
        check: py({ mustUse: ["to_excel"] }),
        hints: ['to_excel("summary.xlsx", sheet_name="By category", index=False)', "Without index=False the file gets an extra unnamed column of row numbers."],
      }),
      code({
        prompt: "Write two sheets into **summary.xlsx** with one ExcelWriter: **By category** and **By channel** (2024 net revenue, rounded to 2). Return `result` = the sheet names of the saved file, as a DataFrame with a **Sheet** column.",
        starter: `${NET24}\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nby_channel = lines.groupby("Channel", as_index=False)["NetRevenue"].sum().round(2)\n\nwith pd.ExcelWriter("summary.xlsx") as writer:\n    ___\n\nresult = pd.DataFrame({"Sheet": pd.ExcelFile("summary.xlsx").sheet_names})`,
        solution: `${NET24}\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nby_channel = lines.groupby("Channel", as_index=False)["NetRevenue"].sum().round(2)\n\nwith pd.ExcelWriter("summary.xlsx") as writer:\n    by_category.to_excel(writer, sheet_name="By category", index=False)\n    by_channel.to_excel(writer, sheet_name="By channel", index=False)\n\nresult = pd.DataFrame({"Sheet": pd.ExcelFile("summary.xlsx").sheet_names})`,
        check: py({ mustUse: ["ExcelWriter"] }),
        hints: ['Inside the with block: by_category.to_excel(writer, sheet_name="By category", index=False)', "Then the same for by_channel. The file is saved when the block ends."],
      }),
      code({
        prompt: "Make a **month × category** cross-tab of 2024 net revenue (pivot_table, months as rows 1–12, categories as columns, blanks as 0, rounded to 2), write it to **pivot.xlsx** with its index (the month numbers), and read it back with `index_col=0` into `result`.",
        starter: `${NET24}\n\nlines["Month"] = lines["OrderDate"].dt.month\nresult = lines`,
        solution: `${NET24}\n\nlines["Month"] = lines["OrderDate"].dt.month\npivot = lines.pivot_table(index="Month", columns="Category", values="NetRevenue", aggfunc="sum", fill_value=0).round(2)\npivot.to_excel("pivot.xlsx", sheet_name="Pivot")\nresult = pd.read_excel("pivot.xlsx", sheet_name="Pivot", index_col=0)`,
        check: py({ mustUse: ["pivot_table", "to_excel"] }),
        hints: ['pivot_table(index="Month", columns="Category", values="NetRevenue", aggfunc="sum", fill_value=0)', "Keep the index this time: it holds the month numbers.", 'pd.read_excel("pivot.xlsx", sheet_name="Pivot", index_col=0)'],
      }),
      mcq(
        "Your saved workbook has an extra first column of numbers 0, 1, 2… Why?",
        ["Excel added row numbers", "to_excel wrote the DataFrame's index; pass index=False (or set a meaningful index first)", "The data has duplicates", "openpyxl is missing"],
        1,
        "The index is written by default because sometimes it matters (like the month numbers in a pivot). For plain tables, index=False.",
      ),
    ]),

    // ------------------------------------------------------------------ L4
    lesson("openpyxl: formatting, formulas and charts", [
      concept(
        "Editing the workbook itself",
        "pandas moves **data** in and out. **openpyxl** works on the workbook as Excel sees it: cells, styles, formulas and charts.\n\n- `wb = load_workbook(\"file.xlsx\")`, `ws = wb[\"Sheet\"]`; new files: `wb = Workbook()`, `ws = wb.active`.\n- Cells: `ws[\"A1\"].value`, `ws.cell(row=2, column=3)`; rows: `ws.append([...])`, `ws.iter_rows(values_only=True)`.\n- Formatting: `Font(bold=True)`, `PatternFill`, `cell.number_format = \"#,##0.00\"`, `ws.column_dimensions[\"A\"].width = 18`, `ws.freeze_panes = \"A2\"`.\n- Formulas are just text: `ws[\"B6\"] = \"=SUM(B2:B5)\"`. openpyxl **doesn't calculate** them; Excel does when the file is opened. (So `load_workbook(..., data_only=True)` shows None for formulas written by openpyxl.)\n- Native Excel charts: `BarChart()` with `Reference(...)` ranges, then `ws.add_chart(chart, \"D2\")`. They stay live, editable Excel charts.\n- `wb.save(\"file.xlsx\")` writes it.",
        {
          analogy: "pandas is the delivery van that brings the furniture; openpyxl is the interior designer who arranges it, hangs the pictures and puts labels on the drawers.",
          code: 'from openpyxl import Workbook\nfrom openpyxl.styles import Font\n\nwb = Workbook()\nws = wb.active\nws.title = "Summary"\nws.append(["Category", "Revenue"])\nws["A1"].font = Font(bold=True)\nws["B6"] = "=SUM(B2:B5)"\nwb.save("styled.xlsx")',
        },
      ),
      code({
        prompt: "With openpyxl, open **monthly-report.xlsx**, go through the **Monthly report** sheet's rows (`iter_rows(values_only=True)`), find the row whose first cell is **Total**, and return its last value (the year's total) as `result`.",
        starter: 'from openpyxl import load_workbook\n\nwb = load_workbook("monthly-report.xlsx")\nws = wb["Monthly report"]\nresult = ws["A1"].value',
        solution: 'from openpyxl import load_workbook\n\nwb = load_workbook("monthly-report.xlsx")\nws = wb["Monthly report"]\nresult = None\nfor row in ws.iter_rows(values_only=True):\n    if row[0] == "Total":\n        result = row[-1]',
        check: py({ mustUse: ["load_workbook", "iter_rows"] }),
        hints: ["Each row from iter_rows(values_only=True) is a tuple of values.", 'if row[0] == "Total": result = row[-1]'],
        explain: "91,565.80: the same Net Revenue 2024 as the DAX course, which is a quick way to check a report someone sends you.",
      }),
      code({
        prompt: "Build **styled.xlsx** with openpyxl: a sheet **Summary** with the header row Category / Revenue (bold), one row per category (2024 net revenue, rounded to 2), number format `#,##0.00` on the revenue cells, a **Total** row with the formula `=SUM(B2:B5)` in B6, column A width 18, and the header frozen (`freeze_panes = \"A2\"`). Then return a check table from the saved file: `result` with columns **Check** and **Value** for: `B6` (its formula), `A1 bold`, `B2 format`, `freeze`.",
        starter: `${NET24}\nfrom openpyxl import Workbook, load_workbook\nfrom openpyxl.styles import Font\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nwb = Workbook()\nws = wb.active\nws.title = "Summary"\n___\nwb.save("styled.xlsx")\n\nws2 = load_workbook("styled.xlsx")["Summary"]\nresult = pd.DataFrame({\n    "Check": ["B6", "A1 bold", "B2 format", "freeze"],\n    "Value": [str(ws2["B6"].value), str(ws2["A1"].font.b), ws2["B2"].number_format, str(ws2.freeze_panes)],\n})`,
        solution: `${NET24}\nfrom openpyxl import Workbook, load_workbook\nfrom openpyxl.styles import Font\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nwb = Workbook()\nws = wb.active\nws.title = "Summary"\nws.append(["Category", "Revenue"])\nfor name, revenue in by_category.itertuples(index=False):\n    ws.append([name, float(revenue)])\nws.append(["Total", "=SUM(B2:B5)"])\nfor c in ws[1]:\n    c.font = Font(bold=True)\nfor row in ws.iter_rows(min_row=2, min_col=2, max_col=2):\n    for c in row:\n        c.number_format = "#,##0.00"\nws.column_dimensions["A"].width = 18\nws.freeze_panes = "A2"\nwb.save("styled.xlsx")\n\nws2 = load_workbook("styled.xlsx")["Summary"]\nresult = pd.DataFrame({\n    "Check": ["B6", "A1 bold", "B2 format", "freeze"],\n    "Value": [str(ws2["B6"].value), str(ws2["A1"].font.b), ws2["B2"].number_format, str(ws2.freeze_panes)],\n})`,
        check: py({ mustUse: ["Font", "number_format", "freeze_panes"] }),
        hints: ['ws.append(["Category", "Revenue"]), then one ws.append([name, revenue]) per row, then ws.append(["Total", "=SUM(B2:B5)"]).', "Bold every cell of row 1: for c in ws[1]: c.font = Font(bold=True)", 'Format B2:B6: loop over ws.iter_rows(min_row=2, min_col=2, max_col=2) and set c.number_format = "#,##0.00".'],
        explain: "B6 holds the formula text; Excel works out the total when someone opens the file, so it stays right if they edit a number.",
      }),
      code({
        prompt: "Add a native Excel **bar chart** to the Summary sheet: categories from A2:A5, values from B1:B5 (with the header as the series name), title **2024 net revenue by category**, placed at D2. Save as **chart.xlsx**. An .xlsx file is a zip of XML parts, so prove the chart is there: `result` = the parts of the saved file whose name contains `chart`, as a DataFrame with a **Part** column.",
        starter: `${NET24}\nimport zipfile\nfrom openpyxl import Workbook\nfrom openpyxl.chart import BarChart, Reference\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nwb = Workbook()\nws = wb.active\nws.title = "Summary"\nws.append(["Category", "Revenue"])\nfor name, revenue in by_category.itertuples(index=False):\n    ws.append([name, float(revenue)])\n___\nwb.save("chart.xlsx")\n\nresult = pd.DataFrame({"Part": [n for n in zipfile.ZipFile("chart.xlsx").namelist() if "chart" in n]})`,
        solution: `${NET24}\nimport zipfile\nfrom openpyxl import Workbook\nfrom openpyxl.chart import BarChart, Reference\n\nby_category = lines.groupby("Category", as_index=False)["NetRevenue"].sum().round(2)\nwb = Workbook()\nws = wb.active\nws.title = "Summary"\nws.append(["Category", "Revenue"])\nfor name, revenue in by_category.itertuples(index=False):\n    ws.append([name, float(revenue)])\n\nchart = BarChart()\nchart.title = "2024 net revenue by category"\nchart.add_data(Reference(ws, min_col=2, min_row=1, max_row=5), titles_from_data=True)\nchart.set_categories(Reference(ws, min_col=1, min_row=2, max_row=5))\nws.add_chart(chart, "D2")\nwb.save("chart.xlsx")\n\nresult = pd.DataFrame({"Part": [n for n in zipfile.ZipFile("chart.xlsx").namelist() if "chart" in n]})`,
        check: py({ mustUse: ["BarChart", "add_chart"] }),
        hints: ["chart = BarChart(); chart.title = \"...\"", "chart.add_data(Reference(ws, min_col=2, min_row=1, max_row=5), titles_from_data=True)", 'chart.set_categories(Reference(ws, min_col=1, min_row=2, max_row=5)); ws.add_chart(chart, "D2")'],
        explain: "xl/charts/chart1.xml is a real Excel chart: whoever opens the file can restyle it, and it updates when the numbers change.",
      }),
      mcq(
        "You write `ws[\"B6\"] = \"=SUM(B2:B5)\"` with openpyxl, save, and read the file back with `load_workbook(..., data_only=True)`. B6 is None. Why?",
        ["The formula is wrong", "openpyxl stores formulas but doesn't calculate them; the value only exists after Excel opens and saves the file", "data_only deletes formulas", "B6 is outside the sheet"],
        1,
        "openpyxl isn't a calculation engine. If you need the number in Python, calculate it with pandas; keep the formula for the people using the file.",
      ),
      match("Match the job to the tool", [
        ["Read or write a table of data", "pandas read_excel / to_excel"],
        ["Bold a header, set number formats, freeze panes", "openpyxl styles"],
        ["A total that updates when someone edits the sheet", "An Excel formula written by openpyxl"],
        ["A chart the reader can restyle in Excel", "openpyxl.chart"],
      ]),
    ]),

    // ------------------------------------------------------------------ L5
    lesson("Automate a monthly report", [
      concept(
        "Write it once, run it every month",
        "The payoff: a script that turns raw data into the finished workbook in seconds, the same way every time.\n\n1. **Read** the source (or several).\n2. **Clean and check**: types, blanks, totals that reconcile.\n3. **Summarise** with pandas.\n4. **Write** with pandas (`startrow` leaves room for a title).\n5. **Format** with openpyxl: title, bold headers, number formats, frozen panes, column widths, a chart.\n6. **Save** under a dated name and read it back as a final check.\n\nWhen to use which: **Power Query** when the result stays in Excel or Power BI and others will refresh it themselves; **Python scripts** when you produce files for other people, combine many files, or need logic Power Query makes awkward; **Python in Excel** (next unit) when the analysis should live inside the workbook.",
        {
          analogy: "A bread machine: put the ingredients in the same way, press start, and get the same loaf every time, instead of kneading by hand each morning.",
        },
      ),
      code({
        prompt: "The full pipeline. From pedal-and-co.xlsx, build a **month × category** table of 2024 net revenue (months 1–12 as rows, blanks as 0, rounded to 2) and write it to **report-2024.xlsx**, sheet **Report**, starting at row 3 (`startrow=2`). Then with openpyxl: put the title **Net revenue 2024 by month and category** in A1 in bold, make the header row (row 3) bold, apply `#,##0.00` to the numbers, freeze panes at **B4**, and save. Finally read it back (`header=2, index_col=0`) into `result`.",
        starter: `${NET24}\nfrom openpyxl import load_workbook\nfrom openpyxl.styles import Font\n\nlines["Month"] = lines["OrderDate"].dt.month\n# 1. pivot  2. to_excel with startrow=2  3. format with openpyxl  4. read back\nresult = ___`,
        solution: `${NET24}\nfrom openpyxl import load_workbook\nfrom openpyxl.styles import Font\n\nlines["Month"] = lines["OrderDate"].dt.month\npivot = lines.pivot_table(index="Month", columns="Category", values="NetRevenue", aggfunc="sum", fill_value=0).round(2)\npivot.to_excel("report-2024.xlsx", sheet_name="Report", startrow=2)\n\nwb = load_workbook("report-2024.xlsx")\nws = wb["Report"]\nws["A1"] = "Net revenue 2024 by month and category"\nws["A1"].font = Font(bold=True, size=14)\nfor c in ws[3]:\n    c.font = Font(bold=True)\nfor row in ws.iter_rows(min_row=4, min_col=2):\n    for c in row:\n        c.number_format = "#,##0.00"\nws.freeze_panes = "B4"\nwb.save("report-2024.xlsx")\n\nresult = pd.read_excel("report-2024.xlsx", sheet_name="Report", header=2, index_col=0)`,
        check: py({ mustUse: ["to_excel", "load_workbook", "freeze_panes"] }),
        hints: ['pivot_table(index="Month", columns="Category", values="NetRevenue", aggfunc="sum", fill_value=0).round(2)', 'pivot.to_excel("report-2024.xlsx", sheet_name="Report", startrow=2) leaves rows 1–2 for the title.', "Re-open with load_workbook, style ws[\"A1\"], each cell of ws[3], the numbers from row 4, set freeze_panes, save, then read back."],
        explain: "Change the year in one place and the whole report rebuilds. That's the time you save every month.",
      }),
      mcq(
        "Your manager asks for the same Excel pack every Monday from three exported files. What's the most reliable approach?",
        ["Copy and paste each week", "A script (or Power Query) that reads the three files, checks totals, builds the summary and formats it, run each Monday", "Email the raw files", "Build it by hand and keep last week's as a template"],
        1,
        "Automate the repeatable part and add a check (totals reconcile) so a bad export is caught before anyone sees the pack.",
      ),
    ]),
  ]),

  // ======================================================================
  unit("Python in Excel (=PY)", "Excel's built-in Python: write pandas in a cell with =PY, reference the grid with xl(), and return tables, numbers and charts to the sheet.", [
    // ------------------------------------------------------------------ L1
    lesson("Your first =PY cell", [
      concept(
        "Python inside a cell",
        "**Python in Excel** (Microsoft 365: Excel for Windows, Mac and the web) lets a cell run Python. Type `=PY` in a cell and choose PY (or press **Ctrl+Alt+Shift+P**, or **Formulas → Insert Python**); the cell becomes a Python editor. Commit it with **Ctrl+Enter** (Enter adds a new line). For longer code, **Ctrl+Alt+Shift+F2** opens the Python code editor pane.\n\n- The code runs in the **Microsoft Cloud**, on an Anaconda-based Python, and the result comes back to the cell.\n- **xl()** reads the grid: `xl(\"Sales[#All]\", headers=True)` gives a pandas DataFrame of the whole table with its headers.\n- The cell's value is **the last line** of its code.\n- Already imported for you (Formulas → **Initialization**): `numpy as np`, `pandas as pd`, `matplotlib.pyplot as plt`, `seaborn as sns`, `statsmodels as sm`.\n\n**In this app** the code box is your PY cell: the last line is the result. The practice workbook has each practice table as an Excel table (`Sales[#All]`, `Product[Category]`…) and as a Power Query connection (`xl(\"Invoices\")`), plus an **Inputs** sheet with a few assumptions in A1:B5.",
        {
          analogy: "A cell with a small notebook folded inside it: you write a few lines of Python on the inside page, close it, and the cell shows the answer on its cover.",
          code: 'df = xl("Sales[#All]", headers=True)\ndf["Quantity"].sum()',
          tip: "In Excel, the PY formula can't be combined with other Excel functions in the same cell, and it isn't typed directly into the formula bar as =PY(...): Excel builds it from what you write in the Python editor.",
        },
      ),
      code({
        prompt: "Write a PY cell that returns the **total units sold** (sum of Quantity) from the Sales table. The starter forgets `headers=True`, so the column names come in as the first row of data.",
        starter: 'df = xl("Sales[#All]")\ndf["Quantity"].sum()',
        solution: 'df = xl("Sales[#All]", headers=True)\ndf["Quantity"].sum()',
        check: cell({ mustUse: ["xl("] }),
        hints: ["Without headers=True, the columns are numbered 0, 1, 2… and the header row is data.", 'xl("Sales[#All]", headers=True)'],
      }),
      code({
        prompt: "A PY cell that returns **net revenue by Channel** (Quantity × UnitPrice × (1 − Discount)), rounded to 2 decimals, as a DataFrame with Channel and NetRevenue. In Excel, set the output to Excel value and it spills into the grid.",
        starter: 'sales = xl("Sales[#All]", headers=True)\nsales',
        solution: 'sales = xl("Sales[#All]", headers=True)\nsales["NetRevenue"] = sales["Quantity"] * sales["UnitPrice"] * (1 - sales["Discount"])\nsales.groupby("Channel", as_index=False)["NetRevenue"].sum().round(2)',
        check: cell({ mustUse: ["groupby"] }),
        hints: ['sales["NetRevenue"] = sales["Quantity"] * sales["UnitPrice"] * (1 - sales["Discount"])', 'End with the expression itself: sales.groupby("Channel", as_index=False)["NetRevenue"].sum().round(2)'],
      }),
      fill("Read a whole Excel table, using its first row as column names.", 'xl("Sales[#All]", headers=___)', ["True"], "headers=True makes the header row the DataFrame's column names.", ["True", "False", "1", "\"yes\""]),
      mcq(
        "A PY cell contains three lines: it reads a table, adds a column, and the third line is `df.head()`. What does the cell show?",
        ["Nothing until you print()", "The value of the last line: the first five rows of df", "The table from the first line", "An error, cells can only have one line"],
        1,
        "Like a Jupyter notebook cell, the last expression is the result. print() output goes to the Diagnostics pane instead.",
      ),
    ]),

    // ------------------------------------------------------------------ L2
    lesson("Referencing Excel data with xl()", [
      concept(
        "Everything comes in through xl()",
        "`xl()` accepts ranges, names, tables and Power Query connections:\n\n- A **single cell**, `xl(\"Inputs!B2\")`, gives a single value.\n- A **range**, `xl(\"A1:B5\", headers=True)`, gives a DataFrame.\n- A whole **table**: `xl(\"Sales[#All]\", headers=True)`. One **column**: `xl(\"Product[UnitPrice]\")` gives a one-column DataFrame (column 0).\n- A **Power Query connection**, loaded with *Only Create Connection*: `xl(\"Invoices\")` gives a DataFrame. This is how external data gets in: functions like `pd.read_csv` and `pd.read_excel` can't open files from a PY cell, for security.\n\nWhile editing a PY cell you can click or drag on the sheet and Excel writes the xl() reference for you.",
        {
          analogy: "xl() is the cell's only window to the outside: it sees the workbook and its Power Query connections, but it can't open your hard drive or the internet.",
          code: 'growth = xl("Inputs!B2")\nprices = xl("Product[UnitPrice]")\ninvoices = xl("Invoices")',
          tip: "The practice Inputs sheet: A1:B5 = Item/Value, Growth rate 0.08, Target margin 0.45, Year 2024, Discount cap 0.15.",
        },
      ),
      code({
        prompt: "A forecast driven by the sheet: read the **growth rate** from **Inputs!B2**, and return 2024 net revenue by Category with **Projected 2025** = Revenue × (1 + growth). Columns: Category, Revenue, Projected 2025 (both rounded to 2).",
        starter: `${PYX_SALES}\ngrowth = 0.08\nlines`,
        solution: `${PYX_SALES}\ngrowth = xl("Inputs!B2")\nby_cat = lines[lines["OrderDate"].dt.year == 2024].groupby("Category", as_index=False)["NetRevenue"].sum()\nby_cat = by_cat.rename(columns={"NetRevenue": "Revenue"})\nby_cat["Projected 2025"] = by_cat["Revenue"] * (1 + growth)\nby_cat.round(2)`,
        check: cell({ mustUse: ['xl("Inputs!B2")'] }),
        hints: ['growth = xl("Inputs!B2") reads one cell as a number, so changing the sheet changes the forecast.', "Filter 2024, group by Category, rename NetRevenue to Revenue, then add the projection."],
        explain: "Hard-coding 0.08 works until someone changes the assumption on the Inputs sheet. Reading the cell keeps the model honest.",
      }),
      code({
        prompt: "Return the **median list price** of all products, reading just the UnitPrice column of the Product table (`xl(\"Product[UnitPrice]\")` gives a one-column DataFrame whose column is 0).",
        starter: 'prices = xl("Product[UnitPrice]")\nprices',
        solution: 'prices = xl("Product[UnitPrice]")\nprices[0].median()',
        check: cell({ mustUse: ["median"] }),
        hints: ["prices[0] is the column as a Series.", "prices[0].median()"],
      }),
      code({
        prompt: "Use the Power Query connections **Invoices** and **Customer**: return each customer's **unpaid** total (invoices with no PaidDate) as Customer and Unpaid, rounded to 2, largest first. Customers with nothing unpaid don't appear.",
        starter: 'invoices = xl("Invoices")\ninvoices',
        solution: 'invoices = xl("Invoices")\ncustomers = xl("Customer")\nunpaid = invoices[invoices["PaidDate"].isna()].merge(customers, on="CustomerKey")\nunpaid.groupby("Customer", as_index=False)["Amount"].sum().rename(columns={"Amount": "Unpaid"}).round(2).sort_values("Unpaid", ascending=False)',
        check: cell({ mustUse: ['xl("Invoices")', 'xl("Customer")'] }),
        hints: ['invoices[invoices["PaidDate"].isna()] keeps the unpaid ones.', 'merge with xl("Customer") on CustomerKey to get names, then groupby("Customer").'],
      }),
      mcq(
        "In a PY cell you write `pd.read_csv(\"C:/data/sales.csv\")`. What happens, and what should you do instead?",
        ["It works if the file exists", "It can't reach your files (the code runs in the Microsoft Cloud); load the CSV with Power Query (Only Create Connection) and use xl(\"QueryName\")", "Use pd.read_excel instead", "Add headers=True"],
        1,
        "All data must come from the workbook or Power Query. That's also how the file stays shareable: the data travels with it.",
      ),
    ]),

    // ------------------------------------------------------------------ L3
    lesson("How Excel runs Python: order, outputs and spills", [
      concept(
        "Row by row, and two kinds of output",
        "**Calculation order**: Python cells run in **row-major order**: left to right along row 1, then row 2, and so on, worksheet by worksheet in workbook order. A variable defined in one cell can be used in any cell that comes **later** in that order.\n\n**Output type** (Python output menu by the formula bar, or **Ctrl+Alt+Shift+M**):\n\n- **Python object**: the cell shows a card (e.g. DataFrame); the full object stays in Python for later cells. Good for intermediate steps.\n- **Excel value**: the result is converted to Excel values; a DataFrame **spills** into the cells below and to the right. Good for numbers people will read, chart or reference with Excel formulas.\n\nIf something already sits where a result wants to spill, you get **#SPILL!**: clear those cells or move the formula.\n\n**Recalculation**: in Partial or Manual calculation mode, Python cells don't recalculate automatically; press **F9** (or Formulas → Calculate Now).",
        {
          analogy: "Reading a page of a book: left to right, top to bottom. A cell can only use what has already been \"read\" before it.",
        },
      ),
      code({
        prompt: "A PY cell whose result is meant to spill as a report: return a **Category × Year** table of net revenue (pivot_table with Category as rows and the order year as columns, rounded to 2).",
        starter: `${PYX_SALES}\nlines`,
        solution: `${PYX_SALES}\nlines["Year"] = lines["OrderDate"].dt.year\nlines.pivot_table(index="Category", columns="Year", values="NetRevenue", aggfunc="sum").round(2)`,
        check: cell({ mustUse: ["pivot_table"] }),
        hints: ['lines["Year"] = lines["OrderDate"].dt.year', 'lines.pivot_table(index="Category", columns="Year", values="NetRevenue", aggfunc="sum").round(2)'],
        explain: "As an Excel value this spills a 5 × 3 block (headers included) that ordinary Excel charts and formulas can use.",
      }),
      mcq(
        "Cell A3 uses a variable `df` that is defined in cell C10 of the same sheet. What happens?",
        ["It works, Python sees the whole sheet at once", "A3 calculates before C10 (row 3 comes before row 10), so df isn't defined yet and A3 shows #PYTHON!", "Excel moves the cells", "It works after F9"],
        1,
        "Define data in the top-left, use it below or to the right. A common layout: one \"load\" cell at the top, analysis cells under it.",
      ),
      mcq(
        "You load and clean a big table in one PY cell, and three later cells analyse it. Which output type should the loading cell use?",
        ["Excel value, so it spills", "Python object: the DataFrame stays in Python for the later cells without filling the grid", "It doesn't matter", "Neither, use a CSV"],
        1,
        "Python object keeps intermediate results in memory and the sheet tidy; switch the final summary cells to Excel value.",
      ),
      match("Match the shortcut to what it does in Python in Excel", [
        ["Ctrl+Enter", "Commit the Python code in the cell"],
        ["Ctrl+Alt+Shift+M", "Switch between Python object and Excel value output"],
        ["Ctrl+Alt+Shift+C", "Display a plot over the cells"],
        ["Ctrl+Alt+Shift+F9", "Reset the Python runtime"],
      ]),
    ]),

    // ------------------------------------------------------------------ L4
    lesson("Analysis in a cell", [
      concept(
        "The libraries, right in the grid",
        "Anything you'd do in a notebook, you can do in a PY cell: trends with numpy, outliers with z-scores, correlations, regressions with statsmodels. The data comes from xl() and the answer goes back to the sheet, where your Excel formulas and charts can use it.\n\nKeep each cell to **one idea**: a load cell, a trend cell, an outlier cell. That's easier to check, and each result is visible in the grid.",
        {
          analogy: "A calculator with a statistics degree, living in one cell of your spreadsheet.",
          code: 'monthly = lines.groupby(lines["OrderDate"].dt.month)["NetRevenue"].sum()\nslope, intercept = np.polyfit(monthly.index, monthly.values, 1)',
        },
      ),
      code({
        prompt: "Return the **monthly trend** of 2024 net revenue: total net revenue per month (1–12), then the slope of a straight-line fit (`np.polyfit(x, y, 1)`), rounded to 2. It's how much revenue grows per month.",
        starter: `${PYX_SALES}\nmonthly = lines.groupby(lines["OrderDate"].dt.month)["NetRevenue"].sum()\nmonthly`,
        solution: `${PYX_SALES}\nl24 = lines[lines["OrderDate"].dt.year == 2024]\nmonthly = l24.groupby(l24["OrderDate"].dt.month)["NetRevenue"].sum()\nslope, intercept = np.polyfit(monthly.index, monthly.values, 1)\nround(slope, 2)`,
        check: cell({ mustUse: ["polyfit"] }),
        hints: ["Filter 2024 first, then group by the month number.", "slope, intercept = np.polyfit(monthly.index, monthly.values, 1)", "The last line is the result: round(slope, 2)"],
      }),
      code({
        prompt: "Find **unusual expense months**: total Expenses per month (YearMonth as text like 2024-11), then the z-score ((value − mean) ÷ standard deviation). Return the months with z > 2: YearMonth, Total and z (both rounded to 2).",
        starter: 'exp = xl("Expenses")\nexp',
        solution: 'exp = xl("Expenses")\nexp["YearMonth"] = exp["ExpenseDate"].dt.strftime("%Y-%m")\nmonthly = exp.groupby("YearMonth", as_index=False)["Amount"].sum().rename(columns={"Amount": "Total"})\nmonthly["z"] = (monthly["Total"] - monthly["Total"].mean()) / monthly["Total"].std()\nmonthly[monthly["z"] > 2].round(2)',
        check: cell({ mustUse: ["std"] }),
        hints: ['exp["ExpenseDate"].dt.strftime("%Y-%m") makes the YearMonth text.', 'z = (Total − mean) / std, then keep monthly[monthly["z"] > 2].'],
        explain: "Only November 2024 stands out (z ≈ 2.6): the Marketing overspend, about 1,150 against a 300 budget. Explain a flagged month before anyone asks about it."
      }),
      code({
        prompt: "Do bigger discounts come with bigger orders? Return the **correlation** between Discount and Quantity on the Sales lines, rounded to 3.",
        starter: 'sales = xl("Sales[#All]", headers=True)\nsales',
        solution: 'sales = xl("Sales[#All]", headers=True)\nround(sales["Discount"].corr(sales["Quantity"]), 3)',
        check: cell({ mustUse: ["corr"] }),
        hints: ['sales["Discount"].corr(sales["Quantity"]) gives Pearson correlation between −1 and 1.'],
        explain: "A number near 0 means discount size and order size barely move together, so discounts aren't buying bigger baskets here.",
      }),
    ]),

    // ------------------------------------------------------------------ L5
    lesson("Charts in a cell", [
      concept(
        "Plots come back as pictures",
        "matplotlib (`plt`) and seaborn (`sns`) charts are returned as an **image object** in the cell. Then:\n\n- Click the card to preview it.\n- **Display Plot over Cells** (right-click, or **Ctrl+Alt+Shift+C**) puts a floating copy on the sheet that you can move and resize, for a dashboard.\n- Set the output to **Excel value** to place the image inside the cell (resize or merge cells to make it bigger).\n- Keep each chart's code in one cell, after the cells that prepare its data.\n\nThe same rules make a chart presentation-ready: sorted bars, a title that states the point, labels instead of gridlines.",
        {
          analogy: "A photo printed straight into the cell, from a darkroom that develops whatever your Python draws.",
          code: 'fig, ax = plt.subplots()\nax.barh(by_cat["Category"], by_cat["NetRevenue"])\nax.set_title("Bikes bring in most of the revenue")',
        },
      ),
      code({
        prompt: "In a PY cell, draw a **horizontal bar chart** of 2024 net revenue by category, sorted so the largest bar is at the top, with a title. (In Excel you'd then use Display Plot over Cells.)",
        starter: `${PYX_SALES}\nby_cat = lines[lines["OrderDate"].dt.year == 2024].groupby("Category", as_index=False)["NetRevenue"].sum()\nby_cat`,
        solution: `${PYX_SALES}\nby_cat = lines[lines["OrderDate"].dt.year == 2024].groupby("Category", as_index=False)["NetRevenue"].sum()\nby_cat = by_cat.sort_values("NetRevenue")\nfig, ax = plt.subplots(figsize=(7, 3.5))\nax.barh(by_cat["Category"], by_cat["NetRevenue"], color="#2a63c9")\nax.set_title("Bikes bring in most of 2024 net revenue", loc="left")\nax.spines[["top", "right"]].set_visible(False)\nfig`,
        check: cell({
          runOnly: true,
          chartCheck: 'assert len(bars(ax)) == 4, "Draw one bar per category (4 bars)."\nws = [b.get_width() for b in bars(ax)]\nassert ws == sorted(ws), "Sort so the largest bar is at the top (sort ascending before barh)."\nassert ax.get_title(loc="left") or ax.get_title(), "Add a title that says what the chart shows."',
        }),
        hints: ['Sort ascending before barh: by_cat.sort_values("NetRevenue") (barh draws the first row at the bottom).', 'fig, ax = plt.subplots(); ax.barh(by_cat["Category"], by_cat["NetRevenue"])', 'ax.set_title("…", loc="left")'],
      }),
      mcq(
        "You want a Python chart on an Excel dashboard sheet, where you can move and resize it freely. What do you do?",
        ["Copy the code into a chart", "Use Display Plot over Cells (Ctrl+Alt+Shift+C) on the PY cell", "Change it to a pie chart", "Print it"],
        1,
        "Excel calls it a linked floating plot: you can drag and resize it while the original stays in its cell.",
      ),
    ]),

    // ------------------------------------------------------------------ L6
    lesson("Errors, limits and good practice", [
      concept(
        "When a PY cell shows an error",
        "- **#PYTHON!**: an error in your Python, usually syntax. The **Diagnostics** pane (right-click → Diagnostics for this cell) shows the message and anything you printed.\n- **#BUSY!**: still calculating in the cloud. If it lasts over a minute, reset the runtime (Formulas → Reset runtime, Ctrl+Alt+Shift+F9).\n- **#CONNECT!**: the connection to the Microsoft Cloud failed; reset the runtime.\n- **#TIMEOUT!**: the code ran longer than the limit (File → Options → Advanced → Python Formula Timeout).\n- **#CALC!**: the cell references a volatile cell (like RAND), or more than **100 MB** of data.\n- **#SPILL!**: cells where the result wants to spill aren't empty.\n- **#BLOCKED!**: Python in Excel isn't available for this account or workbook. **#UNKNOWN!**: this Excel version doesn't support it.\n\nLimits to plan for: it needs an internet connection (the code runs in the cloud), external data comes only through Power Query, you can't pip install (use the libraries in the Anaconda distribution), and the Initialization imports apply per workbook.",
        {
          analogy: "Ordering from a kitchen in another building: #BUSY! is \"still cooking\", #CONNECT! is \"the phone line dropped\", #PYTHON! is \"the recipe has a mistake\".",
        },
      ),
      match("Match the error to its cause", [
        ["#PYTHON!", "An error in the Python code"],
        ["#SPILL!", "The result can't spill because cells are in the way"],
        ["#CALC!", "A volatile reference like RAND, or over 100 MB of data"],
        ["#BUSY!", "Still calculating in the Microsoft Cloud"],
      ]),
      mcq(
        "A PY cell shows #PYTHON!. Where do you find out what went wrong?",
        ["In the cell comment", "In the Diagnostics pane (right-click the cell → Diagnostics for this cell), which shows the Python error and any print output", "In Power Query", "Excel doesn't say"],
        1,
        "The Diagnostics pane is your notebook output: errors, warnings and print() all appear there.",
      ),
      mcq(
        "Which job suits Python in Excel better than a local Python script?",
        ["Combining 200 CSV files from a folder every night", "An analysis that should live inside a shared workbook and update when its inputs change, like a forecast driven by an Inputs sheet", "Downloading data from a website", "Installing a niche package from PyPI"],
        1,
        "Python in Excel can't read local folders, reach the web or pip install. It shines when the analysis belongs inside the workbook people already use.",
      ),
      mcq(
        "You need a library that isn't imported by default. What do you do?",
        ["pip install it in a cell", "Import it in a cell or in Formulas → Initialization, if it's in the Anaconda distribution Python in Excel provides", "It's impossible", "Use Power Query"],
        1,
        "Python in Excel can import the libraries it ships with; Initialization holds the workbook's default imports.",
      ),
    ]),
  ]),
];
