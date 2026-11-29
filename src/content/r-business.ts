import { code, concept, lesson, match, mcq, unit } from "./types";

export const rBusinessUnits = [
  unit("Planning & finance analytics", "Stock value, supplier reliability, budget variance and cash balance in base R.", [
    lesson("Stock and suppliers", [
      concept(
        "The planning data frames",
        "Each planning table is a data.frame by name: `Inventory`, `PurchaseOrders`, `Forecast`, `Expenses`, `Budget`, `Account`, `Invoices`, `CashTransactions`. Dates are `Date` objects (blank dates are `NA`), and `Expedited` is logical.",
        { analogy: "The same filing cabinet, a few more drawers — each drawer is a data.frame." },
      ),
      code({
        prompt: "`dataset` is Inventory. Year-end stock value by category: keep the 2024-12-31 snapshot, merge Product's Category, add **StockValue** = ClosingUnits × UnitCost, and set `result` with aggregate().",
        starter: 'inv <- dataset[dataset$SnapshotDate == as.Date("2024-12-31"), ]\n\nresult <- ',
        solution: 'inv <- dataset[dataset$SnapshotDate == as.Date("2024-12-31"), ]\ninv <- merge(inv, Product[, c("ProductKey", "Category")], by = "ProductKey")\ninv$StockValue <- inv$ClosingUnits * inv$UnitCost\nresult <- aggregate(StockValue ~ Category, data = inv, FUN = sum)',
        check: { dataset: "Inventory", mustUse: ["merge"] },
        hints: ['merge(inv, Product[, c("ProductKey", "Category")], by = "ProductKey")', "aggregate(StockValue ~ Category, data = inv, FUN = sum)"],
      }),
      concept(
        "The mean of TRUE/FALSE is a percentage",
        "R treats TRUE as 1 and FALSE as 0, so `mean(x <= y)` is the share of rows where the condition holds. That turns 'was it on time?' straight into an on-time %.",
        {
          analogy: "Ticking a checkbox for each delivery that arrived on time, then counting the ticks out of the total.",
          code: "po$OnTime <- po$ReceivedDate <= po$ExpectedDate\naggregate(OnTime ~ Supplier, data = po, FUN = mean)",
        },
      ),
      code({
        prompt: "`dataset` is PurchaseOrders. Keep received, non-expedited orders, add **OnTime** (ReceivedDate ≤ ExpectedDate), and set `result` to the on-time share per Supplier.",
        starter: "po <- dataset[!is.na(dataset$ReceivedDate) & !dataset$Expedited, ]\n\nresult <- ",
        solution: "po <- dataset[!is.na(dataset$ReceivedDate) & !dataset$Expedited, ]\npo$OnTime <- po$ReceivedDate <= po$ExpectedDate\nresult <- aggregate(OnTime ~ Supplier, data = po, FUN = mean)",
        check: { dataset: "PurchaseOrders" },
        hints: ["po$OnTime <- po$ReceivedDate <= po$ExpectedDate", "aggregate(OnTime ~ Supplier, data = po, FUN = mean)"],
        explain: "GearHub is reliable; ThreadCo is on time only one delivery in five.",
      }),
      mcq(
        "Clothing's supplier is often 1–3 weeks late. Which planning change protects sales?",
        ["Hold more safety stock (raise the reorder point) for clothing", "Lower the reorder point", "Order clothing less often in bigger batches only when it runs out", "Ignore it"],
        0,
        "Unreliable lead times need a bigger buffer — or a more reliable supplier.",
      ),
    ]),
    lesson("Budget and cash", [
      code({
        prompt: "`dataset` is Expenses. 2024 budget vs actual: aggregate Amount and BudgetAmount by Account, merge, add **Variance** (Amount − BudgetAmount), and set `result` sorted by Variance, largest first.",
        starter: 'a <- aggregate(Amount ~ Account, data = dataset[format(dataset$ExpenseDate, "%Y") == "2024", ], FUN = sum)\nb <- aggregate(BudgetAmount ~ Account, data = Budget[format(Budget$MonthStart, "%Y") == "2024", ], FUN = sum)\n\nresult <- ',
        solution: 'a <- aggregate(Amount ~ Account, data = dataset[format(dataset$ExpenseDate, "%Y") == "2024", ], FUN = sum)\nb <- aggregate(BudgetAmount ~ Account, data = Budget[format(Budget$MonthStart, "%Y") == "2024", ], FUN = sum)\nv <- merge(b, a, by = "Account")\nv$Variance <- v$Amount - v$BudgetAmount\nresult <- v[order(v$Variance, decreasing = TRUE), ]',
        check: { dataset: "Expenses", ordered: true },
        hints: ['merge(b, a, by = "Account")', "v[order(v$Variance, decreasing = TRUE), ]"],
        explain: "Marketing and bank fees are over budget; travel and logistics are well under.",
      }),
      concept(
        "cumsum() for balances",
        "Aggregate the ledger by month (aggregate() sorts the months for you), then `cumsum()` the net amounts to get each month-end balance.",
        { analogy: "Stacking the monthly deposits and withdrawals on top of each other: the height of the stack is the balance.", code: "m$Balance <- cumsum(m$Amount)" },
      ),
      code({
        prompt: "`dataset` is CashTransactions. Add **Month** (format \"%Y-%m\"), aggregate Amount by Month, add the running **Balance**, and set `result`.",
        starter: 'cash <- dataset\ncash$Month <- format(cash$TxnDate, "%Y-%m")\n\nresult <- ',
        solution: 'cash <- dataset\ncash$Month <- format(cash$TxnDate, "%Y-%m")\nm <- aggregate(Amount ~ Month, data = cash, FUN = sum)\nm$Balance <- cumsum(m$Amount)\nresult <- m',
        check: { dataset: "CashTransactions", mustUse: ["cumsum"] },
        hints: ["m <- aggregate(Amount ~ Month, data = cash, FUN = sum)", "m$Balance <- cumsum(m$Amount)"],
      }),
      code({
        prompt: "`dataset` is CashTransactions. Draw a barplot of 2024 net cash flow by Activity (Operating, Investing, Financing). Graded on running and using barplot.",
        starter: 'cash <- dataset[format(dataset$TxnDate, "%Y") == "2024", ]\n',
        solution: 'cash <- dataset[format(dataset$TxnDate, "%Y") == "2024", ]\nact <- aggregate(Amount ~ Activity, data = cash, FUN = sum)\nbarplot(act$Amount, names.arg = act$Activity, main = "2024 net cash flow by activity")',
        check: { dataset: "CashTransactions", runOnly: true, mustUse: ["barplot"] },
        hints: ["aggregate(Amount ~ Activity, data = cash, FUN = sum)", "barplot(act$Amount, names.arg = act$Activity)"],
      }),
      match("Match the R tool to the job.", [
        ["aggregate()", "Totals per group"],
        ["merge()", "Put budget next to actual"],
        ["cumsum()", "Running balance"],
        ["is.na()", "Find unpaid invoices"],
      ]),
    ]),
  ]),
];
