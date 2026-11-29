import { code, concept, fill, lesson, match, mcq, unit } from "./types";

/*
 * Crisp, clean visuals with matplotlib. Every chart exercise is graded by
 * inspecting the finished figure (chartCheck), not just by "it ran".
 * Colours used throughout: context grey #B8BEC8, accent blue #2563EB,
 * warning orange #C2410C (blue/orange stays readable for colour-blind readers).
 */

const CAT_REV = `import matplotlib.pyplot as plt
df = dataset.merge(Product[["ProductKey", "Category"]], on="ProductKey")
df["Revenue"] = df["Quantity"] * df["UnitPrice"] * (1 - df["Discount"])
rev = df.groupby("Category")["Revenue"].sum().sort_values()`;

const PROD_REV = `import matplotlib.pyplot as plt
s = dataset[dataset["OrderDate"].dt.year == 2024].merge(Product[["ProductKey", "Product"]], on="ProductKey")
s["Revenue"] = s["Quantity"] * s["UnitPrice"] * (1 - s["Discount"])
rev = s.groupby("Product")["Revenue"].sum()`;

const MONTHLY = `import matplotlib.pyplot as plt
df = dataset.copy()
df["Revenue"] = df["Quantity"] * df["UnitPrice"] * (1 - df["Discount"])
df["Year"] = df["OrderDate"].dt.year
df["Month"] = df["OrderDate"].dt.month
m = df.pivot_table(index="Month", columns="Year", values="Revenue", aggfunc="sum").reindex(range(1, 13)).fillna(0)`;

const VARIANCE = `import matplotlib.pyplot as plt
actual = dataset[dataset["ExpenseDate"].dt.year == 2024].groupby("Account")["Amount"].sum()
budget = Budget[Budget["MonthStart"].dt.year == 2024].groupby("Account")["BudgetAmount"].sum()
var = (actual - budget).sort_values()`;

const CASH = `import matplotlib.pyplot as plt
from matplotlib.ticker import StrMethodFormatter
daily = dataset.groupby("TxnDate")["Amount"].sum().cumsum()`;

const MULTI = `import matplotlib.pyplot as plt
df = dataset[dataset["OrderDate"].dt.year == 2024].merge(Product[["ProductKey", "Category"]], on="ProductKey")
df["Revenue"] = df["Quantity"] * df["UnitPrice"] * (1 - df["Discount"])
df["Month"] = df["OrderDate"].dt.month
m = df.pivot_table(index="Month", columns="Category", values="Revenue", aggfunc="sum").reindex(range(1, 13)).fillna(0)`;

const MONTHS = '["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]';

/** Shared check snippets (Python, run against the learner's figure). */
const HAS_AX = `assert ax is not None, "Start with fig, ax = plt.subplots() so there's an axes to style."\n`;
const SPINES = `assert not ax.spines["top"].get_visible() and not ax.spines["right"].get_visible(), 'Hide the top and right spines: ax.spines[["top", "right"]].set_visible(False)'\n`;
const IS_GREY = `def is_grey(h):\n    r, g_, b_ = mcolors.to_rgb(h)\n    return max(r, g_, b_) - min(r, g_, b_) < 0.12\n`;

export const pythonVisualUnits = [
  unit("Crisp, clean visuals", "Declutter, sort, colour with purpose, label directly and annotate the story: charts that read in five seconds.", [
    lesson("Declutter first", [
      concept(
        "Every pixel should earn its place",
        "Default charts come with furniture you never use: a box around the plot, a legend for one series, gridlines, an axis that repeats the labels. Clean charts start by **removing** things, then adding back only what helps the reader.\n\nWork on the axes object, not on `plt`: `fig, ax = plt.subplots()` gives you `ax`, and every styling call (`ax.spines`, `ax.set_title`, `ax.bar_label`) targets it. That habit is what makes small multiples and Power BI visuals easy later.",
        {
          analogy: "Tidying a room before guests arrive. You don't buy new furniture; you take the clutter off the table so the one thing you want people to see (the cake) stands out.",
          code: 'fig, ax = plt.subplots(figsize=(7, 4))\nax.barh(rev.index, rev.values, color="#2563EB")\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("Bikes bring in most of our revenue", loc="left")',
          tip: "A title that states the takeaway (\"Bikes bring in most of our revenue\") does more work than one that names the chart (\"Revenue by category\").",
        },
      ),
      code({
        prompt: "`dataset` is Sales and `rev` is revenue per category. Clean up the chart: hide the **top and right spines**, and replace the title with a sentence that states the takeaway (at least 20 characters).",
        starter: `${CAT_REV}\n\nfig, ax = plt.subplots(figsize=(7, 4))\nax.bar(rev.index, rev.values)\nax.set_title("Revenue by category")`,
        solution: `${CAT_REV}\n\nfig, ax = plt.subplots(figsize=(7, 4))\nax.bar(rev.index, rev.values, color="#2563EB")\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("Bikes bring in most of our revenue", loc="left")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          chartCheck: `${HAS_AX}${SPINES}assert len(ax.get_title("left") or ax.get_title()) >= 20, 'Make the title a sentence with the takeaway (20+ characters), e.g. "Bikes bring in most of our revenue".'`,
        },
        hints: ['ax.spines[["top", "right"]].set_visible(False)', 'ax.set_title("Bikes bring in most of our revenue", loc="left") puts a takeaway title on the left, where the eye starts.'],
      }),
      code({
        prompt: "`rev` is 2024 revenue per product. Twelve product names don't fit under vertical bars. Draw **horizontal** bars with `ax.barh`, **sorted** so the biggest product is at the top.",
        starter: `${PROD_REV}\n\nfig, ax = plt.subplots(figsize=(7, 5))\nax.bar(rev.index, rev.values)\nax.spines[["top", "right"]].set_visible(False)`,
        solution: `${PROD_REV}\nrev = rev.sort_values()\n\nfig, ax = plt.subplots(figsize=(7, 5))\nax.barh(rev.index, rev.values, color="#2563EB")\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("City Bike led 2024 revenue", loc="left")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          chartCheck: `${HAS_AX}b = bars(ax)
assert len(b) == 12, f"Draw one bar per product (12); found {len(b)}."
assert len({round(p.get_x(), 6) for p in b}) == 1, "Make the bars horizontal with ax.barh(...) so the names read left to right."
w = [p.get_width() for p in sorted(b, key=lambda p: p.get_y())]
assert all(w[i] <= w[i + 1] + 1e-9 for i in range(len(w) - 1)), "Sort first: rev = rev.sort_values(). barh draws from the bottom up, so ascending order puts the biggest bar on top."`,
        },
        hints: ["rev = rev.sort_values() (ascending)", "barh draws the first value at the bottom, so ascending order ends with the biggest bar at the top.", 'ax.barh(rev.index, rev.values, color="#2563EB")'],
      }),
      mcq(
        "Why sort bars by value instead of alphabetically?",
        ["Alphabetical order is harder for matplotlib", "The ranking becomes the shape of the chart, so readers see biggest-to-smallest without reading every bar", "Sorted bars use less ink", "Power BI requires it"],
        1,
        "Unless the categories have a natural order (months, sizes), order by value. The eye reads the ranking instantly.",
      ),
      code({
        prompt: "Label each bar with its value using `ax.bar_label(..., fmt=\"{:,.0f}\")`. With labels on every bar the x axis just repeats them, so **hide the x axis** and the **bottom spine** too.",
        starter: `${PROD_REV}\nrev = rev.sort_values()\n\nfig, ax = plt.subplots(figsize=(7, 5))\nbars_ = ax.barh(rev.index, rev.values, color="#2563EB")\nax.spines[["top", "right"]].set_visible(False)`,
        solution: `${PROD_REV}\nrev = rev.sort_values()\n\nfig, ax = plt.subplots(figsize=(7, 5))\nbars_ = ax.barh(rev.index, rev.values, color="#2563EB")\nax.bar_label(bars_, fmt="{:,.0f}", padding=3)\nax.spines[["top", "right", "bottom"]].set_visible(False)\nax.xaxis.set_visible(False)\nax.set_title("2024 revenue by product", loc="left")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          chartCheck: `${HAS_AX}b = bars(ax)
assert len(ax.texts) >= len(b) > 0, 'Label every bar: ax.bar_label(bars_, fmt="{:,.0f}", padding=3)'
assert any("," in t.get_text() for t in ax.texts), 'Format the labels with thousands separators: fmt="{:,.0f}"'
assert not ax.xaxis.get_visible() or len(ax.get_xticks()) == 0, "Hide the x axis: ax.xaxis.set_visible(False)"
assert not ax.spines["bottom"].get_visible(), 'Hide the bottom spine too: ax.spines[["top", "right", "bottom"]].set_visible(False)'`,
        },
        hints: ['ax.bar_label(bars_, fmt="{:,.0f}", padding=3)', "ax.xaxis.set_visible(False)", 'Add "bottom" to the list of spines you hide.'],
      }),
      fill("Hide the box lines you don't need.", 'ax.spines[["top", "right"]].___(False)', ["set_visible"], "Spines are the four lines around the plot area; most clean charts keep only the left (or none).", ["set_visible", "hide", "remove", "set_alpha"]),
    ]),
    lesson("Colour with purpose", [
      concept(
        "Grey first, then one accent",
        "Colour is the loudest thing on a chart, so spend it on the point you're making. Draw everything in a quiet grey, then give **one** series or bar the accent colour. If everything is highlighted, nothing is.\n\nIn matplotlib you pass a list of colours, one per bar: `color=[accent if v == rev.max() else grey for v in rev]`.",
        {
          analogy: "A highlighter pen. Highlight one sentence on a page and it jumps out; highlight the whole page and you've just made it yellow.",
          code: 'grey, accent = "#B8BEC8", "#2563EB"\ncolors = [accent if v == rev.max() else grey for v in rev.values]\nax.barh(rev.index, rev.values, color=colors)',
        },
      ),
      code({
        prompt: "Colour the category bars **grey** (`#B8BEC8`) and give only the **biggest** category the accent blue (`#2563EB`).",
        starter: `${CAT_REV}\n\nfig, ax = plt.subplots(figsize=(7, 3.5))\nax.barh(rev.index, rev.values)\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("Bikes bring in most of our revenue", loc="left")`,
        solution: `${CAT_REV}\n\ngrey, accent = "#B8BEC8", "#2563EB"\ncolors = [accent if v == rev.max() else grey for v in rev.values]\nfig, ax = plt.subplots(figsize=(7, 3.5))\nax.barh(rev.index, rev.values, color=colors)\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("Bikes bring in most of our revenue", loc="left")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          chartCheck: `${HAS_AX}${IS_GREY}b = bars(ax)
hx = hexes(b)
assert len(set(hx)) == 2, f"Use exactly two colours (grey for context, one accent); you used {len(set(hx))}."
top = max(b, key=lambda p: p.get_width())
accent = mcolors.to_hex(top.get_facecolor())
assert hx.count(accent) == 1, "Only the biggest bar should get the accent colour."
assert all(is_grey(h) for h in hx if h != accent), 'Make the other bars grey, e.g. "#B8BEC8".'
assert not is_grey(accent), "The highlighted bar should be a real colour, not another grey."`,
        },
        hints: ['colors = [accent if v == rev.max() else grey for v in rev.values]', "Pass the list with color=colors."],
      }),
      code({
        prompt: "`m` holds monthly revenue with a column per year. Compare 2024 to 2023 without a legend: draw **2023 in grey** first, **2024 in the accent blue**, and label each line at its end with `ax.text`.",
        starter: `${MONTHLY}\n\nfig, ax = plt.subplots(figsize=(8, 4))\nax.plot(m.index, m[2023], label="2023")\nax.plot(m.index, m[2024], label="2024")\nax.legend()\nax.spines[["top", "right"]].set_visible(False)`,
        solution: `${MONTHLY}\n\nfig, ax = plt.subplots(figsize=(8, 4))\nax.plot(m.index, m[2023], color="#B8BEC8", linewidth=2)\nax.plot(m.index, m[2024], color="#2563EB", linewidth=3)\nax.text(12.25, m[2023].iloc[-1], "2023", color="#8A919C", va="center")\nax.text(12.25, m[2024].iloc[-1], "2024", color="#2563EB", va="center", fontweight="bold")\nax.set_xticks(range(1, 13), ${MONTHS})\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("2024 is running well ahead of 2023", loc="left")`,
        check: {
          dataset: "Sales",
          runOnly: true,
          chartCheck: `${HAS_AX}${IS_GREY}assert len(ax.lines) == 2, f"Draw two lines, one per year; found {len(ax.lines)}."
assert ax.get_legend() is None, "Drop the legend (no ax.legend()) and label the lines directly instead."
labels = [t.get_text() for t in ax.texts]
assert any("2023" in t for t in labels) and any("2024" in t for t in labels), 'Label both lines at their end, e.g. ax.text(12.25, m[2024].iloc[-1], "2024", va="center")'
c = [mcolors.to_hex(l.get_color()) for l in ax.lines]
assert is_grey(c[0]) and not is_grey(c[1]), "Draw 2023 (the first line) in grey and 2024 in the accent colour."`,
        },
        hints: ['ax.plot(m.index, m[2023], color="#B8BEC8")', 'ax.text(12.25, m[2024].iloc[-1], "2024", color="#2563EB", va="center")', "Remove ax.legend()."],
      }),
      mcq(
        "You need two colours that colour-blind readers can tell apart. Which pair is safest?",
        ["Red and green", "Blue and orange", "Green and brown", "Red and orange"],
        1,
        "Red-green colour blindness affects about 1 in 12 men. Blue/orange differ in both hue and lightness, so they stay distinct.",
      ),
      match("Match the clutter to its fix", [
        ["A legend for two lines", "Label the lines at their ends"],
        ["Every bar a different colour", "Grey bars, one accent"],
        ["Axis repeating the bar labels", "Hide the axis"],
        ["Title that names the chart", "Title that states the takeaway"],
      ]),
    ]),
    lesson("Business-ready charts", [
      concept(
        "Point at the story",
        "Business charts answer a question: where are we over budget? When does cash get tight? Three tools do most of the work:\n\n- a **reference line** (`ax.axvline(0)`) that shows \"on target\",\n- **number formats** (`StrMethodFormatter(\"{x:,.0f}\")`) so 12000 reads as 12,000,\n- an **annotation** (`ax.annotate`) with an arrow to the point that matters.",
        {
          analogy: "A tour guide doesn't just show you the cathedral; they point at the gargoyle and tell you why it matters. ax.annotate is the guide's finger.",
          code: 'low = daily.idxmin()\nax.annotate(f"Low {daily.min():,.0f}", xy=(low, daily.min()), xytext=(-25, 12),\n            textcoords="offset points", ha="right", arrowprops=dict(arrowstyle="-", color="#555555"))',
        },
      ),
      code({
        prompt: "`dataset` is Expenses and `var` is 2024 actual minus budget per account. Make a variance chart: bars **over budget (positive) in orange** `#C2410C`, the rest grey, and a **zero line** with `ax.axvline(0)`.",
        starter: `${VARIANCE}\n\nfig, ax = plt.subplots(figsize=(7, 4))\nax.barh(var.index, var.values)\nax.spines[["top", "right"]].set_visible(False)`,
        solution: `${VARIANCE}\n\ncolors = ["#C2410C" if v > 0 else "#B8BEC8" for v in var.values]\nfig, ax = plt.subplots(figsize=(7, 4))\nax.barh(var.index, var.values, color=colors)\nax.axvline(0, color="#333333", linewidth=1)\nax.spines[["top", "right", "left"]].set_visible(False)\nax.tick_params(axis="y", length=0)\nax.set_title("Marketing and bank fees ran over budget in 2024", loc="left")`,
        check: {
          dataset: "Expenses",
          runOnly: true,
          chartCheck: `${HAS_AX}b = bars(ax)
assert len(b) == 8, f"Draw one bar per account (8); found {len(b)}."
over = {mcolors.to_hex(p.get_facecolor()) for p in b if p.get_width() > 0}
under = {mcolors.to_hex(p.get_facecolor()) for p in b if p.get_width() <= 0}
assert len(over) == 1 and len(under) == 1 and over != under, 'Colour by sign: one colour for over budget (v > 0), another for the rest. colors = ["#C2410C" if v > 0 else "#B8BEC8" for v in var.values]'
assert any(len(l.get_xdata()) and np.allclose(np.asarray(l.get_xdata(), dtype=float), 0) for l in ax.lines), "Add a zero line so readers can see where on budget is: ax.axvline(0, color=\\"#333333\\", linewidth=1)"`,
        },
        hints: ['colors = ["#C2410C" if v > 0 else "#B8BEC8" for v in var.values]', 'ax.axvline(0, color="#333333", linewidth=1)'],
      }),
      code({
        prompt: "`dataset` is CashTransactions and `daily` is the running cash balance. **Annotate the lowest point** with `ax.annotate` (anchor `xy` on the low), and format the y axis with thousands separators using `StrMethodFormatter(\"{x:,.0f}\")`.",
        starter: `${CASH}\n\nfig, ax = plt.subplots(figsize=(8, 4))\nax.plot(daily.index, daily.values, color="#2563EB", linewidth=1.5)\nax.spines[["top", "right"]].set_visible(False)`,
        solution: `${CASH}\n\nfig, ax = plt.subplots(figsize=(8, 4))\nax.plot(daily.index, daily.values, color="#2563EB", linewidth=1.5)\nlow = daily.idxmin()\nax.annotate(f"Low: {daily.min():,.0f} on {low:%d %b %Y}", xy=(low, daily.min()), xytext=(-25, 12),\n            textcoords="offset points", ha="right", va="center", arrowprops=dict(arrowstyle="-", color="#555555"))\nax.yaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))\nax.spines[["top", "right"]].set_visible(False)\nax.set_title("Cash got tight in spring 2024", loc="left")`,
        check: {
          dataset: "CashTransactions",
          runOnly: true,
          chartCheck: `${HAS_AX}from matplotlib.text import Annotation
from matplotlib.ticker import ScalarFormatter
assert ax.lines, "Plot the balance with ax.plot(daily.index, daily.values)."
y = np.asarray(ax.lines[0].get_ydata(), dtype=float)
ann = [t for t in ax.texts if isinstance(t, Annotation)]
assert ann, "Point at the low with ax.annotate(text, xy=(date, value), ...)."
assert any(abs(float(a.xy[1]) - y.min()) < 1 for a in ann), "Anchor the annotation on the lowest balance: xy=(daily.idxmin(), daily.min())"
assert not isinstance(ax.yaxis.get_major_formatter(), ScalarFormatter), 'Format the y axis: ax.yaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))'`,
        },
        hints: ["low = daily.idxmin() gives the date; daily.min() the value.", 'ax.annotate("Low", xy=(low, daily.min()), xytext=(-25, 12), textcoords="offset points", arrowprops=dict(arrowstyle="-"))', 'ax.yaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))'],
      }),
      code({
        prompt: "Four lines on one chart turn into spaghetti. Draw **small multiples** instead: `plt.subplots(2, 2, sharey=True)`, one panel per category, each with **one line** and the **category as its title**.",
        starter: `${MULTI}\n\nfig, ax = plt.subplots(figsize=(8, 4))\nfor cat in m.columns:\n    ax.plot(m.index, m[cat], label=cat)\nax.legend()`,
        solution: `${MULTI}\n\nfig, axs = plt.subplots(2, 2, figsize=(8, 5), sharex=True, sharey=True)\nfor ax, cat in zip(axs.flat, m.columns):\n    ax.plot(m.index, m[cat], color="#2563EB", linewidth=2)\n    ax.set_title(cat, loc="left", fontsize=11)\n    ax.spines[["top", "right"]].set_visible(False)\nfig.suptitle("2024 monthly revenue by category", x=0.01, ha="left", fontweight="bold")\nfig.tight_layout()`,
        check: {
          dataset: "Sales",
          runOnly: true,
          chartCheck: `assert len(axes) == 4, f"Make one panel per category with plt.subplots(2, 2, ...); found {len(axes)} axes."
titles = {a.get_title("left") or a.get_title() for a in axes}
assert titles == {"Accessories", "Bikes", "Clothing", "Components"}, "Title each panel with its category: ax.set_title(cat, loc=\\"left\\")"
assert all(len(a.lines) == 1 for a in axes), "Each panel should show exactly one line."
assert len({tuple(np.round(a.get_ylim(), 6)) for a in axes}) == 1, "Share the y axis (sharey=True) so the panels compare fairly."`,
        },
        hints: ["fig, axs = plt.subplots(2, 2, figsize=(8, 5), sharex=True, sharey=True)", "for ax, cat in zip(axs.flat, m.columns): ...", "Inside the loop: ax.plot(...) and ax.set_title(cat, loc=\"left\")"],
      }),
      concept(
        "A house style for Power BI Python visuals",
        "Put your style in one block at the top of every Python visual so all your charts match:\n\n- `plt.rcParams.update({...})` sets fonts, spines and colours once.\n- Power BI sizes the image to the visual, so let `fig.tight_layout()` fit the labels.\n- The visual is a static image: no tooltips or cross-filtering, so the title and labels must carry the message.\n- Power BI **removes duplicate rows** from `dataset`. Add a unique column (like OrderID) to the Values well if every row matters.",
        {
          analogy: "A restaurant's plating guide. Every chef plates the dish the same way, so customers recognise it, whoever cooked it.",
          code: 'plt.rcParams.update({\n    "font.family": "sans-serif", "font.size": 11,\n    "axes.spines.top": False, "axes.spines.right": False,\n    "axes.titlelocation": "left", "axes.titleweight": "bold",\n    "axes.prop_cycle": plt.cycler(color=["#2563EB", "#B8BEC8", "#C2410C"]),\n})',
        },
      ),
      mcq(
        "Your Python visual shows fewer orders than the table visual next to it. What's the likely cause?",
        ["matplotlib drops small values", "Power BI removed duplicate rows from dataset; add a unique column like OrderID to the Values well", "Python visuals only get the first 100 rows", "The date column wasn't parsed"],
        1,
        "Power BI de-duplicates the fields you drop into a Python or R visual. Including a unique ID keeps every row.",
      ),
    ]),
  ]),
];
