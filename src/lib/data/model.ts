/**
 * The practice dataset: a small bike shop ("Pedal & Co"), shaped like a
 * typical Power BI star schema. Every engine (DAX, M, SQL, Python, R) reads
 * the same tables, so a learner meets the same numbers in every language.
 *
 * The data is generated from a fixed seed, so it is identical on every device
 * and every run, which is what lets challenges be graded exactly.
 */

import { buildPlanning } from "./planning";

export type ColType = "int" | "number" | "text" | "date" | "bool";
export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export interface SourceTable {
  name: string;
  description: string;
  /** "sales" = the original practice model; "planning" = inventory, finance and cash; "user" = your own data. */
  area: "sales" | "planning" | "user";
  columns: { name: string; type: ColType }[];
  rows: Row[];
}

export interface Relationship {
  from: { table: string; column: string }; // many side
  to: { table: string; column: string }; // one side
  active: boolean;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseIso(s: string): Date {
  return new Date(s + "T00:00:00Z");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const PRODUCTS: Row[] = [
  { ProductKey: 1, Product: "Road Bike", Category: "Bikes", Color: "Red", UnitPrice: 1200, UnitCost: 700 },
  { ProductKey: 2, Product: "Mountain Bike", Category: "Bikes", Color: "Black", UnitPrice: 950, UnitCost: 520 },
  { ProductKey: 3, Product: "City Bike", Category: "Bikes", Color: "Blue", UnitPrice: 600, UnitCost: 330 },
  { ProductKey: 4, Product: "Helmet", Category: "Accessories", Color: "Black", UnitPrice: 60, UnitCost: 25 },
  { ProductKey: 5, Product: "Bottle", Category: "Accessories", Color: "Blue", UnitPrice: 12, UnitCost: 4 },
  { ProductKey: 6, Product: "Lights", Category: "Accessories", Color: "Silver", UnitPrice: 35, UnitCost: 14 },
  { ProductKey: 7, Product: "Lock", Category: "Accessories", Color: "Black", UnitPrice: 40, UnitCost: 18 },
  { ProductKey: 8, Product: "Jersey", Category: "Clothing", Color: "Red", UnitPrice: 55, UnitCost: 22 },
  { ProductKey: 9, Product: "Gloves", Category: "Clothing", Color: "Black", UnitPrice: 25, UnitCost: 9 },
  { ProductKey: 10, Product: "Jacket", Category: "Clothing", Color: "Blue", UnitPrice: 120, UnitCost: 55 },
  { ProductKey: 11, Product: "Chain", Category: "Components", Color: "Silver", UnitPrice: 30, UnitCost: 12 },
  { ProductKey: 12, Product: "Tyre", Category: "Components", Color: "Black", UnitPrice: 45, UnitCost: 20 },
  { ProductKey: 13, Product: "Kickstand", Category: "Components", Color: "Silver", UnitPrice: 18, UnitCost: 7 },
];

const CUSTOMERS: Row[] = [
  { CustomerKey: 1, Customer: "Asha Rao", City: "Bengaluru", Country: "India", Segment: "Consumer" },
  { CustomerKey: 2, Customer: "Vikram Shah", City: "Mumbai", Country: "India", Segment: "Corporate" },
  { CustomerKey: 3, Customer: "Priya Nair", City: "Bengaluru", Country: "India", Segment: "Consumer" },
  { CustomerKey: 4, Customer: "Oliver Smith", City: "London", Country: "UK", Segment: "Consumer" },
  { CustomerKey: 5, Customer: "Emma Jones", City: "Manchester", Country: "UK", Segment: "Corporate" },
  { CustomerKey: 6, Customer: "Liam Brown", City: "New York", Country: "USA", Segment: "Consumer" },
  { CustomerKey: 7, Customer: "Sophia Davis", City: "Chicago", Country: "USA", Segment: "Corporate" },
  { CustomerKey: 8, Customer: "Noah Wilson", City: "Seattle", Country: "USA", Segment: "Consumer" },
  { CustomerKey: 9, Customer: "Lena Fischer", City: "Berlin", Country: "Germany", Segment: "Corporate" },
  { CustomerKey: 10, Customer: "Jonas Weber", City: "Munich", Country: "Germany", Segment: "Consumer" },
];

function buildDates(): Row[] {
  const rows: Row[] = [];
  const start = Date.UTC(2023, 0, 1);
  const end = Date.UTC(2024, 11, 31);
  for (let t = start; t <= end; t += 86400000) {
    const d = new Date(t);
    const m = d.getUTCMonth();
    rows.push({
      Date: isoDate(d),
      Year: d.getUTCFullYear(),
      MonthNum: m + 1,
      Month: MONTHS[m],
      Quarter: "Q" + (Math.floor(m / 3) + 1),
      YearMonth: `${d.getUTCFullYear()}-${String(m + 1).padStart(2, "0")}`,
      Weekday: DAYS[d.getUTCDay()],
      IsWeekend: d.getUTCDay() === 0 || d.getUTCDay() === 6,
    });
  }
  return rows;
}

function buildSales(): Row[] {
  const rand = mulberry32(20240607);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  // Weights make bikes rarer and accessories common, and leave Kickstand unsold.
  const weighted = [1, 2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 11, 11, 12];
  const rows: Row[] = [];
  const start = Date.UTC(2023, 0, 1);
  for (let i = 0; i < 360; i++) {
    // Sales grow in 2024: later dates are slightly more likely.
    const r = Math.sqrt(rand());
    const day = Math.min(730, Math.floor(r * 731));
    const order = new Date(start + day * 86400000);
    const ship = new Date(order.getTime() + (1 + Math.floor(rand() * 6)) * 86400000);
    const productKey = pick(weighted);
    const product = PRODUCTS[productKey - 1];
    const isBike = product.Category === "Bikes";
    const quantity = isBike ? 1 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 5);
    const discount = pick([0, 0, 0, 0.05, 0.1]);
    rows.push({
      OrderID: `SO${1001 + i}`,
      OrderDate: isoDate(order),
      ShipDate: isoDate(ship),
      ProductKey: productKey,
      CustomerKey: 1 + Math.floor(rand() * CUSTOMERS.length),
      Channel: rand() < 0.6 ? "Online" : "Store",
      Quantity: quantity,
      UnitPrice: product.UnitPrice as number,
      Discount: discount,
    });
  }
  rows.sort((a, b) => (a.OrderDate as string).localeCompare(b.OrderDate as string));
  rows.forEach((r, i) => (r.OrderID = `SO${1001 + i}`));
  return rows;
}

function buildTargets(): Row[] {
  const rows: Row[] = [];
  const base: Record<string, number> = { Bikes: 9000, Accessories: 1500, Clothing: 1200, Components: 500 };
  for (const year of [2023, 2024]) {
    for (const cat of Object.keys(base)) {
      const growth = year === 2024 ? 1.25 : 1;
      rows.push({
        Category: cat,
        Year: year,
        Q1: Math.round(base[cat] * growth),
        Q2: Math.round(base[cat] * growth * 1.1),
        Q3: Math.round(base[cat] * growth * 1.05),
        Q4: Math.round(base[cat] * growth * 1.3),
      });
    }
  }
  return rows;
}

/** A deliberately messy export, for Power Query cleaning lessons. */
const RAW_ORDERS: Row[] = [
  { Region: "South", OrderRef: "  so-501 ", OrderDate: "2024-01-05", CustomerName: "asha rao", Amount: "1,200", Status: "shipped" },
  { Region: null, OrderRef: "so-502", OrderDate: "2024-01-07", CustomerName: "PRIYA NAIR ", Amount: "60", Status: "Shipped" },
  { Region: null, OrderRef: "so-503", OrderDate: "2024-01-09", CustomerName: "vikram shah", Amount: "n/a", Status: "cancelled" },
  { Region: "North", OrderRef: "so-504 ", OrderDate: "2024-02-11", CustomerName: " oliver smith", Amount: "950", Status: "shipped" },
  { Region: null, OrderRef: "so-505", OrderDate: "2024-02-15", CustomerName: "Emma Jones", Amount: "", Status: "pending" },
  { Region: null, OrderRef: "so-506", OrderDate: "2024-03-02", CustomerName: "liam BROWN", Amount: "120", Status: "Shipped" },
  { Region: "West", OrderRef: "so-507", OrderDate: "2024-03-08", CustomerName: "lena fischer", Amount: "2,400", Status: "shipped" },
  { Region: null, OrderRef: "SO-508", OrderDate: "2024-03-21", CustomerName: "jonas weber  ", Amount: "45", Status: "CANCELLED" },
];

const SALES_ROWS = buildSales();
const PLAN = buildPlanning(SALES_ROWS, PRODUCTS, CUSTOMERS);

export const TABLES: SourceTable[] = [
  {
    name: "Sales",
    area: "sales",
    description: "One row per order line (the fact table).",
    columns: [
      { name: "OrderID", type: "text" },
      { name: "OrderDate", type: "date" },
      { name: "ShipDate", type: "date" },
      { name: "ProductKey", type: "int" },
      { name: "CustomerKey", type: "int" },
      { name: "Channel", type: "text" },
      { name: "Quantity", type: "int" },
      { name: "UnitPrice", type: "number" },
      { name: "Discount", type: "number" },
    ],
    rows: SALES_ROWS,
  },
  {
    name: "Product",
    area: "sales",
    description: "One row per product (a dimension).",
    columns: [
      { name: "ProductKey", type: "int" },
      { name: "Product", type: "text" },
      { name: "Category", type: "text" },
      { name: "Color", type: "text" },
      { name: "UnitPrice", type: "number" },
      { name: "UnitCost", type: "number" },
    ],
    rows: PRODUCTS,
  },
  {
    name: "Customer",
    area: "sales",
    description: "One row per customer (a dimension).",
    columns: [
      { name: "CustomerKey", type: "int" },
      { name: "Customer", type: "text" },
      { name: "City", type: "text" },
      { name: "Country", type: "text" },
      { name: "Segment", type: "text" },
    ],
    rows: CUSTOMERS,
  },
  {
    name: "Date",
    area: "sales",
    description: "A calendar table, one row per day for 2023 and 2024.",
    columns: [
      { name: "Date", type: "date" },
      { name: "Year", type: "int" },
      { name: "MonthNum", type: "int" },
      { name: "Month", type: "text" },
      { name: "Quarter", type: "text" },
      { name: "YearMonth", type: "text" },
      { name: "Weekday", type: "text" },
      { name: "IsWeekend", type: "bool" },
    ],
    rows: buildDates(),
  },
  {
    name: "Targets",
    area: "sales",
    description: "Quarterly sales targets per category, in a wide layout.",
    columns: [
      { name: "Category", type: "text" },
      { name: "Year", type: "int" },
      { name: "Q1", type: "int" },
      { name: "Q2", type: "int" },
      { name: "Q3", type: "int" },
      { name: "Q4", type: "int" },
    ],
    rows: buildTargets(),
  },
  {
    name: "RawOrders",
    area: "sales",
    description: "A messy export: stray spaces, mixed case, text amounts, gaps.",
    columns: [
      { name: "Region", type: "text" },
      { name: "OrderRef", type: "text" },
      { name: "OrderDate", type: "text" },
      { name: "CustomerName", type: "text" },
      { name: "Amount", type: "text" },
      { name: "Status", type: "text" },
    ],
    rows: RAW_ORDERS,
  },
  {
    name: "Inventory",
    area: "planning",
    description: "Month-end stock snapshot per product: opening + received − sold = closing.",
    columns: [
      { name: "SnapshotDate", type: "date" },
      { name: "ProductKey", type: "int" },
      { name: "OpeningUnits", type: "int" },
      { name: "ReceivedUnits", type: "int" },
      { name: "SoldUnits", type: "int" },
      { name: "ClosingUnits", type: "int" },
      { name: "DaysOutOfStock", type: "int" },
      { name: "ReorderPoint", type: "int" },
      { name: "UnitCost", type: "number" },
    ],
    rows: PLAN.inventory,
  },
  {
    name: "PurchaseOrders",
    area: "planning",
    description: "Every supplier order. Blank ReceivedDate = still in transit; Expedited = same-day rush order at a 15% premium.",
    columns: [
      { name: "PONumber", type: "text" },
      { name: "Supplier", type: "text" },
      { name: "ProductKey", type: "int" },
      { name: "OrderDate", type: "date" },
      { name: "ExpectedDate", type: "date" },
      { name: "ReceivedDate", type: "date" },
      { name: "Units", type: "int" },
      { name: "UnitCost", type: "number" },
      { name: "Expedited", type: "bool" },
      { name: "PaidDate", type: "date" },
    ],
    rows: PLAN.purchaseOrders,
  },
  {
    name: "Forecast",
    area: "planning",
    description: "Demand forecast in units per product per month, for 2024.",
    columns: [
      { name: "MonthStart", type: "date" },
      { name: "ProductKey", type: "int" },
      { name: "ForecastUnits", type: "int" },
    ],
    rows: PLAN.forecast,
  },
  {
    name: "Account",
    area: "planning",
    description: "The chart of expense accounts — a dimension shared by Expenses and Budget.",
    columns: [
      { name: "Account", type: "text" },
      { name: "AccountGroup", type: "text" },
      { name: "CostType", type: "text" },
    ],
    rows: PLAN.accounts,
  },
  {
    name: "Expenses",
    area: "planning",
    description: "Operating expense transactions. Blank PaidDate = not yet paid at year end.",
    columns: [
      { name: "ExpenseID", type: "text" },
      { name: "ExpenseDate", type: "date" },
      { name: "Account", type: "text" },
      { name: "Vendor", type: "text" },
      { name: "Amount", type: "number" },
      { name: "PaidDate", type: "date" },
    ],
    rows: PLAN.expenses,
  },
  {
    name: "Budget",
    area: "planning",
    description: "Monthly expense budget per account, for 2023 and 2024.",
    columns: [
      { name: "MonthStart", type: "date" },
      { name: "Account", type: "text" },
      { name: "BudgetAmount", type: "number" },
    ],
    rows: PLAN.budget,
  },
  {
    name: "Invoices",
    area: "planning",
    description: "One invoice per order line. Card = paid at purchase; Net 30 = corporate credit. Blank PaidDate = still owed.",
    columns: [
      { name: "InvoiceID", type: "text" },
      { name: "OrderID", type: "text" },
      { name: "CustomerKey", type: "int" },
      { name: "InvoiceDate", type: "date" },
      { name: "Terms", type: "text" },
      { name: "DueDate", type: "date" },
      { name: "Amount", type: "number" },
      { name: "PaidDate", type: "date" },
    ],
    rows: PLAN.invoices,
  },
  {
    name: "CashTransactions",
    area: "planning",
    description: "The bank ledger: + money in, − money out, classified as Operating, Investing or Financing.",
    columns: [
      { name: "TxnID", type: "text" },
      { name: "TxnDate", type: "date" },
      { name: "Type", type: "text" },
      { name: "Activity", type: "text" },
      { name: "Counterparty", type: "text" },
      { name: "Amount", type: "number" },
      { name: "Reference", type: "text" },
    ],
    rows: PLAN.cash,
  },
];

export const RELATIONSHIPS: Relationship[] = [
  { from: { table: "Sales", column: "ProductKey" }, to: { table: "Product", column: "ProductKey" }, active: true },
  { from: { table: "Sales", column: "CustomerKey" }, to: { table: "Customer", column: "CustomerKey" }, active: true },
  { from: { table: "Sales", column: "OrderDate" }, to: { table: "Date", column: "Date" }, active: true },
  { from: { table: "Sales", column: "ShipDate" }, to: { table: "Date", column: "Date" }, active: false },
  { from: { table: "Inventory", column: "ProductKey" }, to: { table: "Product", column: "ProductKey" }, active: true },
  { from: { table: "Inventory", column: "SnapshotDate" }, to: { table: "Date", column: "Date" }, active: true },
  { from: { table: "PurchaseOrders", column: "ProductKey" }, to: { table: "Product", column: "ProductKey" }, active: true },
  { from: { table: "PurchaseOrders", column: "OrderDate" }, to: { table: "Date", column: "Date" }, active: true },
  { from: { table: "PurchaseOrders", column: "ReceivedDate" }, to: { table: "Date", column: "Date" }, active: false },
  { from: { table: "Forecast", column: "ProductKey" }, to: { table: "Product", column: "ProductKey" }, active: true },
  { from: { table: "Forecast", column: "MonthStart" }, to: { table: "Date", column: "Date" }, active: true },
  { from: { table: "Expenses", column: "Account" }, to: { table: "Account", column: "Account" }, active: true },
  { from: { table: "Expenses", column: "ExpenseDate" }, to: { table: "Date", column: "Date" }, active: true },
  { from: { table: "Expenses", column: "PaidDate" }, to: { table: "Date", column: "Date" }, active: false },
  { from: { table: "Budget", column: "Account" }, to: { table: "Account", column: "Account" }, active: true },
  { from: { table: "Budget", column: "MonthStart" }, to: { table: "Date", column: "Date" }, active: true },
  { from: { table: "Invoices", column: "CustomerKey" }, to: { table: "Customer", column: "CustomerKey" }, active: true },
  { from: { table: "Invoices", column: "InvoiceDate" }, to: { table: "Date", column: "Date" }, active: true },
  { from: { table: "Invoices", column: "PaidDate" }, to: { table: "Date", column: "Date" }, active: false },
  { from: { table: "CashTransactions", column: "TxnDate" }, to: { table: "Date", column: "Date" }, active: true },
];

export function getTable(name: string): SourceTable {
  const t = TABLES.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (!t) throw new Error(`Unknown table ${name}`);
  return t;
}

/** The tables learners see by default in data previews and the explorer. */
export const MODEL_TABLES = ["Sales", "Product", "Customer", "Date"];

/** Bumped whenever your own tables change, so engines that cache tables (Python, R) reload them. */
export let DATA_VERSION = 0;

/** Replace the learner's own tables (area "user") in the shared table list every engine reads. */
export function setUserTables(tables: SourceTable[]) {
  for (let i = TABLES.length - 1; i >= 0; i--) if (TABLES[i].area === "user") TABLES.splice(i, 1);
  TABLES.push(...tables.map((t) => ({ ...t, area: "user" as const })));
  DATA_VERSION++;
}
