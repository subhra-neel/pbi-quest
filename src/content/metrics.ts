/** Business metrics you can practise on the Pedal & Co dataset, with the lessons that teach them. */
export interface Metric {
  name: string;
  question: string;
  formula: string;
  tables: string[];
  lessons: string[]; // lesson ids
}

export interface MetricGroup {
  title: string;
  metrics: Metric[];
}

export const METRIC_GROUPS: MetricGroup[] = [
  {
    title: "Sales & profit",
    metrics: [
      { name: "Net revenue", question: "What did customers actually pay?", formula: "Σ quantity × price × (1 − discount)", tables: ["Sales"], lessons: ["dax-u12-l2"] },
      { name: "Gross margin %", question: "How much of each sale is left after the cost of the goods?", formula: "(net revenue − COGS) ÷ net revenue", tables: ["Sales", "Product"], lessons: ["dax-u12-l2", "sql-u8-l2"] },
      { name: "Operating profit", question: "Did the business make money after running costs?", formula: "gross profit − operating expenses", tables: ["Sales", "Product", "Expenses"], lessons: ["dax-u12-l2", "sql-u8-l2"] },
      { name: "Break-even revenue", question: "How much must we sell to cover fixed costs?", formula: "fixed costs ÷ gross margin %", tables: ["Expenses", "Account", "Sales"], lessons: ["dax-u12-l2"] },
      { name: "ABC classification", question: "Which few products drive most of the revenue?", formula: "running share of revenue: A ≤ 80%, B ≤ 95%, C", tables: ["Sales", "Product"], lessons: ["python-u7-l1"] },
    ],
  },
  {
    title: "Inventory & supply",
    metrics: [
      { name: "Stock on hand", question: "How many units / how much money is on the shelf?", formula: "closing units (or × unit cost) on the last date — a balance, not a sum", tables: ["Inventory"], lessons: ["dax-u11-l1", "m-u8-l1", "sql-u8-l1", "python-u7-l1", "r-u6-l1"] },
      { name: "Inventory turnover", question: "How many times did the stock sell through and refill?", formula: "COGS ÷ average stock value", tables: ["Inventory", "Sales", "Product"], lessons: ["dax-u11-l2"] },
      { name: "Days of inventory (DIO)", question: "How long does stock sit before it sells?", formula: "average stock value ÷ COGS × 365", tables: ["Inventory", "Sales", "Product"], lessons: ["dax-u11-l2"] },
      { name: "Sell-through %", question: "What share of available stock sold?", formula: "units sold ÷ (opening stock + units received)", tables: ["Inventory"], lessons: ["dax-u11-l2"] },
      { name: "Days of cover", question: "How long will today's stock last at the recent pace?", formula: "closing units ÷ (units sold in last 90 days ÷ 90)", tables: ["Inventory", "Sales"], lessons: ["dax-u11-l2", "python-u7-l1"] },
      { name: "Reorder alerts & stock-outs", question: "Which products need ordering, and which ran out?", formula: "closing ≤ reorder point; Σ days out of stock", tables: ["Inventory"], lessons: ["dax-u11-l3", "m-u8-l1", "sql-u8-l1"] },
      { name: "Supplier lead time & on-time %", question: "Which suppliers deliver when they promise?", formula: "avg(received − ordered); received ≤ expected ÷ received orders", tables: ["PurchaseOrders"], lessons: ["dax-u11-l3", "m-u8-l1", "sql-u8-l1", "r-u6-l1"] },
      { name: "Rush-order premium", question: "What did running out cost us?", formula: "Σ units × (rush price − standard cost) on expedited orders", tables: ["PurchaseOrders", "Product"], lessons: ["dax-u11-l3", "sql-u8-l1"] },
      { name: "Forecast bias & WAPE", question: "Do we over- or under-forecast, and by how much?", formula: "(Σforecast − Σactual) ÷ Σactual; Σ|forecast − actual| ÷ Σactual per product-month", tables: ["Forecast", "Sales"], lessons: ["dax-u11-l4", "python-u7-l2"] },
    ],
  },
  {
    title: "Expenses & budget",
    metrics: [
      { name: "Budget variance", question: "Where are we over or under plan?", formula: "actual − budget, and ÷ budget for %", tables: ["Expenses", "Budget", "Account"], lessons: ["dax-u12-l1", "m-u8-l2", "sql-u8-l2", "python-u7-l3", "r-u6-l2"] },
      { name: "Opex % of revenue", question: "How heavy are running costs relative to sales?", formula: "operating expenses ÷ net revenue", tables: ["Expenses", "Sales"], lessons: ["dax-u12-l2"] },
      { name: "Fixed vs variable costs", question: "Which costs move with sales?", formula: "split by Account[CostType]", tables: ["Expenses", "Account"], lessons: ["dax-u12-l2"] },
      { name: "Duplicate entries", question: "Was anything booked twice?", formula: "group by date, vendor, amount; count > 1", tables: ["Expenses"], lessons: ["m-u8-l2", "sql-u8-l2"] },
    ],
  },
  {
    title: "Receivables & cash",
    metrics: [
      { name: "Accounts receivable aging", question: "Who owes us money, and for how long?", formula: "unpaid invoices bucketed by days past due", tables: ["Invoices", "Customer"], lessons: ["dax-u12-l3", "m-u8-l3", "sql-u8-l3", "python-u7-l3"] },
      { name: "Days sales outstanding (DSO)", question: "How many days of sales are waiting to be collected?", formula: "open receivables ÷ revenue of last 90 days × 90", tables: ["Invoices", "Sales"], lessons: ["dax-u12-l3"] },
      { name: "Average days to pay", question: "Which customers pay late?", formula: "avg(paid date − invoice date) on credit invoices", tables: ["Invoices", "Customer"], lessons: ["dax-u12-l3", "sql-u8-l3"] },
      { name: "Cash balance & low point", question: "How much cash do we have, and how close did we get to zero?", formula: "running Σ of the bank ledger; minimum month-end balance", tables: ["CashTransactions"], lessons: ["dax-u12-l4", "m-u8-l3", "sql-u8-l3", "python-u7-l3", "r-u6-l2"] },
      { name: "Cash flow by activity", question: "Where did the cash come from and go?", formula: "Σ amount by Operating / Investing / Financing", tables: ["CashTransactions"], lessons: ["dax-u12-l4", "m-u8-l3", "sql-u8-l3", "r-u6-l2"] },
      { name: "Cash conversion cycle", question: "How long is money tied up between paying suppliers and getting paid?", formula: "DIO + DSO − DPO", tables: ["Inventory", "Invoices", "PurchaseOrders"], lessons: ["dax-u12-l4"] },
    ],
  },
];

/** Things to discover in the data — each with the answer hidden until asked. */
export const DATA_STORIES: { question: string; answer: string; lesson: string }[] = [
  { question: "2024 was profitable. So why did the bank balance barely move?", answer: "Operating profit was about 9.7k, but the shop fit-out (−6k, investing) and loan repayments (−6.6k, financing) absorbed most of it. Cash fell to about 2k at the end of May 2024.", lesson: "dax-u12-l4" },
  { question: "Which products keep running out — and what does it cost?", answer: "The bikes. Their reorder points were set for 2023 volumes; when demand quadrupled in 2024, 11 rush orders were needed at a 15% premium.", lesson: "dax-u11-l3" },
  { question: "Which product is pure dead stock?", answer: "Kickstand: 25 units on the shelf for two years, zero sales — yet the forecast still expects 2 a month.", lesson: "dax-u11-l2" },
  { question: "Which supplier can't be trusted on dates?", answer: "ThreadCo (clothing) is on time only about 1 delivery in 5, often 1–3 weeks late. GearHub is the most reliable.", lesson: "dax-u11-l3" },
  { question: "Is the forecast biased?", answer: "Yes — bikes are over-forecast by about 50%, accessories under-forecast by about 20%. The totals almost cancel out, which hides the problem.", lesson: "dax-u11-l4" },
  { question: "Which expense line blew its budget, and when?", answer: "Marketing in November 2024 — about 1,150 against a 300 budget (the Black Friday campaign).", lesson: "dax-u12-l1" },
  { question: "Why is Salaries under budget early in 2024?", answer: "The budget assumed the new hire from January; payroll only steps up in March.", lesson: "dax-u12-l1" },
  { question: "Was anything entered twice?", answer: "Yes — one Meta Ads marketing bill in June 2024 appears twice with the same date and amount.", lesson: "m-u8-l2" },
  { question: "Which customer is a credit risk?", answer: "Lena Fischer: about 73 days to pay on 30-day terms, two mid-2024 invoices never paid, and most of the overdue balance.", lesson: "dax-u12-l3" },
];
