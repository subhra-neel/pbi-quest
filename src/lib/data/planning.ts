/**
 * Planning & finance tables for Pedal & Co, generated from the Sales table so
 * every number reconciles:
 *
 *   Inventory        month-end stock snapshot per product (opening + received − sold = closing)
 *   PurchaseOrders   every supplier order, incl. late deliveries and expedited rush orders
 *   Forecast         2024 monthly demand forecast per product (with built-in bias)
 *   Account          chart of expense accounts (a dimension)
 *   Expenses         operating expense transactions
 *   Budget           monthly expense budget per account
 *   Invoices         customer invoices — card payments and Net 30 corporate accounts
 *   CashTransactions the bank ledger: every receipt and payment, classified for a cash flow statement
 *
 * Stories planted in the data (for learners to discover):
 *   - Stock policies were set for 2023 volumes; 2024 growth causes stock-outs and costly expedites.
 *   - Kickstand never sells (dead stock); Jacket sits overstocked through 2023.
 *   - ThreadCo (clothing) delivers late; PartsDirect is reliable.
 *   - Bikes are consistently over-forecast, accessories under-forecast.
 *   - Marketing blew its November 2024 budget; the new hire started two months later than budgeted.
 *   - A marketing invoice was entered twice in June 2024.
 *   - Lena Fischer pays late, and two of her invoices are still open at year end.
 *   - 2024 is profitable, yet cash nearly runs out mid-year (inventory + fit-out + loan repayments).
 */
import type { Row } from "./model";

const D0 = Date.UTC(2023, 0, 1);
const LAST = 730; // 2024-12-31
const DAY = 86400000;

const iso = (i: number) => new Date(D0 + i * DAY).toISOString().slice(0, 10);
const idx = (s: string) => Math.round((Date.parse(s + "T00:00:00Z") - D0) / DAY);
const r2 = (x: number) => Math.round(x * 100) / 100;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Month index 0..23 for a day index. */
const monthOf = (i: number) => {
  const d = new Date(D0 + i * DAY);
  return (d.getUTCFullYear() - 2023) * 12 + d.getUTCMonth();
};
const monthStart = (m: number) => iso(Math.round((Date.UTC(2023 + Math.floor(m / 12), m % 12, 1) - D0) / DAY));
const monthEnd = (m: number) => iso(Math.round((Date.UTC(2023 + Math.floor(m / 12), (m % 12) + 1, 0) - D0) / DAY));
const dayOfMonth = (m: number, d: number) => {
  const last = new Date(Date.UTC(2023 + Math.floor(m / 12), (m % 12) + 1, 0)).getUTCDate();
  return Math.round((Date.UTC(2023 + Math.floor(m / 12), m % 12, Math.min(d, last)) - D0) / DAY);
};

const SUPPLIERS: Record<string, { name: string; lead: number; delays: number[] }> = {
  Bikes: { name: "VeloWorks", lead: 21, delays: [0, 0, 0, 2, 5, 9] },
  Accessories: { name: "GearHub", lead: 7, delays: [0, 0, 0, 0, 0, 0, 0, 1] },
  Clothing: { name: "ThreadCo", lead: 14, delays: [0, 3, 6, 9, 14, 20] },
  Components: { name: "PartsDirect", lead: 5, delays: [0, 0, 0, 0, 0, 1] },
};

// Opening stock, reorder point and order quantity — tuned to 2023 volumes on purpose.
const POLICY: Record<number, { init: number; rop: number; qty: number }> = {
  1: { init: 4, rop: 2, qty: 3 },
  2: { init: 4, rop: 2, qty: 3 },
  3: { init: 6, rop: 4, qty: 6 },
  4: { init: 12, rop: 8, qty: 15 },
  5: { init: 20, rop: 10, qty: 25 },
  6: { init: 15, rop: 10, qty: 20 },
  7: { init: 10, rop: 6, qty: 12 },
  8: { init: 10, rop: 5, qty: 10 },
  9: { init: 10, rop: 6, qty: 12 },
  10: { init: 30, rop: 3, qty: 10 },
  11: { init: 12, rop: 8, qty: 15 },
  12: { init: 8, rop: 4, qty: 8 },
  13: { init: 25, rop: 0, qty: 0 },
};

interface PO {
  product: number;
  supplier: string;
  orderIdx: number;
  expectedIdx: number;
  receivedIdx: number; // may be > LAST (still in transit)
  units: number;
  unitCost: number;
  expedited: boolean;
}

export interface PlanningTables {
  inventory: Row[];
  purchaseOrders: Row[];
  forecast: Row[];
  accounts: Row[];
  expenses: Row[];
  budget: Row[];
  invoices: Row[];
  cash: Row[];
}

export function buildPlanning(sales: Row[], products: Row[], customers: Row[]): PlanningTables {
  const product = (k: number) => products[k - 1];
  const customer = (k: number) => customers[k - 1];

  // ---------------------------------------------------------------- demand
  const demand = new Map<string, number>(); // "p|day"
  const monthUnits = new Map<string, number>(); // "p|month"
  for (const s of sales) {
    const p = s.ProductKey as number;
    const d = idx(s.OrderDate as string);
    const q = s.Quantity as number;
    demand.set(`${p}|${d}`, (demand.get(`${p}|${d}`) ?? 0) + q);
    monthUnits.set(`${p}|${monthOf(d)}`, (monthUnits.get(`${p}|${monthOf(d)}`) ?? 0) + q);
  }

  // ---------------------------------------------------------------- inventory simulation
  const rand = rng(77001);
  const pos: PO[] = [];
  const inventory: Row[] = [];
  for (const prod of products) {
    const p = prod.ProductKey as number;
    const cat = prod.Category as string;
    const sup = SUPPLIERS[cat];
    const pol = POLICY[p];
    const cost = prod.UnitCost as number;
    let stock = pol.init;
    const mine: PO[] = [];
    const month = Array.from({ length: 24 }, () => ({ opening: -1, received: 0, sold: 0, closing: 0, out: 0 }));
    for (let i = 0; i <= LAST; i++) {
      const m = monthOf(i);
      if (month[m].opening < 0) month[m].opening = stock;
      for (const po of mine) {
        if (po.receivedIdx === i && !po.expedited) {
          stock += po.units;
          month[m].received += po.units;
        }
      }
      const sold = demand.get(`${p}|${i}`) ?? 0;
      if (sold > stock) {
        // Rush order from the supplier, delivered the same day at a 15% premium.
        const units = sold - stock + Math.ceil(pol.qty / 2);
        const po: PO = { product: p, supplier: sup.name, orderIdx: i, expectedIdx: i, receivedIdx: i, units, unitCost: r2(cost * 1.15), expedited: true };
        mine.push(po);
        stock += units;
        month[m].received += units;
      }
      stock -= sold;
      month[m].sold += sold;
      if (stock === 0) month[m].out++;
      if (pol.rop > 0) {
        const onOrder = mine.filter((po) => !po.expedited && po.orderIdx <= i && po.receivedIdx > i).reduce((s, po) => s + po.units, 0);
        if (stock + onOrder <= pol.rop) {
          const delay = sup.delays[Math.floor(rand() * sup.delays.length)];
          mine.push({ product: p, supplier: sup.name, orderIdx: i, expectedIdx: i + sup.lead, receivedIdx: i + sup.lead + delay, units: pol.qty, unitCost: cost, expedited: false });
        }
      }
      month[m].closing = stock;
    }
    pos.push(...mine);
    month.forEach((mo, m) => {
      inventory.push({
        SnapshotDate: monthEnd(m),
        ProductKey: p,
        OpeningUnits: mo.opening,
        ReceivedUnits: mo.received,
        SoldUnits: mo.sold,
        ClosingUnits: mo.closing,
        DaysOutOfStock: mo.out,
        ReorderPoint: pol.rop,
        UnitCost: cost,
      });
    });
  }
  inventory.sort((a, b) => (a.SnapshotDate as string).localeCompare(b.SnapshotDate as string) || (a.ProductKey as number) - (b.ProductKey as number));

  pos.sort((a, b) => a.orderIdx - b.orderIdx || a.product - b.product);
  const purchaseOrders: Row[] = pos.map((po, n) => {
    const received = po.receivedIdx <= LAST;
    const paidIdx = po.receivedIdx + 30;
    return {
      PONumber: `PO${5001 + n}`,
      Supplier: po.supplier,
      ProductKey: po.product,
      OrderDate: iso(po.orderIdx),
      ExpectedDate: iso(po.expectedIdx),
      ReceivedDate: received ? iso(po.receivedIdx) : null,
      Units: po.units,
      UnitCost: po.unitCost,
      Expedited: po.expedited,
      PaidDate: received && paidIdx <= LAST ? iso(paidIdx) : null,
    };
  });

  // ---------------------------------------------------------------- forecast (2024)
  const fr = rng(88123);
  const BIAS: Record<string, number> = { Bikes: 1.3, Accessories: 0.8, Clothing: 1.0, Components: 1.1 };
  const forecast: Row[] = [];
  for (let m = 12; m < 24; m++) {
    for (const prod of products) {
      const p = prod.ProductKey as number;
      const actual = monthUnits.get(`${p}|${m}`) ?? 0;
      let f: number;
      if (p === 13) f = 2;
      else {
        const base = actual === 0 ? 1 + fr() * 2 : actual;
        f = Math.max(0, Math.round(base * BIAS[prod.Category as string] * (0.8 + fr() * 0.4)));
      }
      forecast.push({ MonthStart: monthStart(m), ProductKey: p, ForecastUnits: f });
    }
  }

  // ---------------------------------------------------------------- accounts, expenses, budget
  const accounts: Row[] = [
    { Account: "Rent", AccountGroup: "Premises", CostType: "Fixed" },
    { Account: "Utilities", AccountGroup: "Premises", CostType: "Fixed" },
    { Account: "Salaries", AccountGroup: "People", CostType: "Fixed" },
    { Account: "Software", AccountGroup: "Operations", CostType: "Fixed" },
    { Account: "Logistics", AccountGroup: "Operations", CostType: "Variable" },
    { Account: "Bank fees", AccountGroup: "Operations", CostType: "Variable" },
    { Account: "Marketing", AccountGroup: "Marketing", CostType: "Variable" },
    { Account: "Travel", AccountGroup: "Sales", CostType: "Variable" },
  ];

  const online = new Array(24).fill(0);
  const card = new Array(24).fill(0);
  for (const s of sales) {
    const m = monthOf(idx(s.OrderDate as string));
    const net = (s.Quantity as number) * (s.UnitPrice as number) * (1 - (s.Discount as number));
    if (s.Channel === "Online") online[m] += net;
    if (customer(s.CustomerKey as number).Segment !== "Corporate") card[m] += net;
  }

  const er = rng(99007);
  type Exp = { day: number; account: string; vendor: string; amount: number; payDays: number };
  const ex: Exp[] = [];
  const add = (day: number, account: string, vendor: string, amount: number, payDays: number) => ex.push({ day, account, vendor, amount: r2(amount), payDays });
  for (let m = 0; m < 24; m++) {
    const y2024 = m >= 12;
    const mon = m % 12;
    add(dayOfMonth(m, 1), "Rent", "Cityside Properties", m >= 15 ? 650 : 500, 0);
    add(dayOfMonth(m, 31), "Salaries", "Payroll", m >= 14 ? 1450 : 800, 0);
    add(dayOfMonth(m, 20), "Utilities", "City Power & Water", 60 + (mon <= 1 || mon >= 10 ? 30 : 0) + er() * 15, 15);
    add(dayOfMonth(m, 3), "Software", "CloudBooks", 35, 0);
    if (mon === 0) add(dayOfMonth(m, 3), "Software", "CloudBooks", 360, 0);
    const mkt = !y2024 ? 110 + er() * 80 : mon === 10 ? 1150 : mon === 11 ? 620 : 220 + er() * 110;
    const parts = mkt > 400 ? 3 : 2;
    const vendors = ["Meta Ads", "Google Ads", "PrintHouse"];
    for (let k = 0; k < parts; k++) add(dayOfMonth(m, 5 + k * 9), "Marketing", vendors[k], mkt / parts, 30);
    const logi = online[m] * 0.035;
    if (logi > 0) {
      add(dayOfMonth(m, 14), "Logistics", "QuickShip", logi * 0.5, 15);
      add(dayOfMonth(m, 28), "Logistics", "QuickShip", logi * 0.5, 15);
    }
    if (card[m] > 0) add(dayOfMonth(m, 31), "Bank fees", "CardPay", card[m] * 0.018, 0);
    if (er() < (y2024 ? 0.55 : 0.3)) add(dayOfMonth(m, 8 + Math.floor(er() * 15)), "Travel", "Various", 70 + er() * 200, 7);
  }
  // A marketing invoice keyed in twice (June 2024).
  const dup = ex.find((e) => e.account === "Marketing" && monthOf(e.day) === 17)!;
  ex.push({ ...dup });
  ex.sort((a, b) => a.day - b.day || a.account.localeCompare(b.account));
  const expenses: Row[] = ex.map((e, n) => ({
    ExpenseID: `EX${String(n + 1).padStart(4, "0")}`,
    ExpenseDate: iso(e.day),
    Account: e.account,
    Vendor: e.vendor,
    Amount: e.amount,
    PaidDate: e.day + e.payDays <= LAST ? iso(e.day + e.payDays) : null,
  }));

  const BUDGET: Record<string, [number, number]> = {
    Rent: [500, 650],
    Utilities: [85, 85],
    Salaries: [800, 1450],
    Software: [35, 35],
    Logistics: [100, 250],
    "Bank fees": [25, 70],
    Marketing: [150, 300],
    Travel: [60, 100],
  };
  const budget: Row[] = [];
  for (let m = 0; m < 24; m++) {
    for (const a of accounts) {
      const acc = a.Account as string;
      let amt = BUDGET[acc][m >= 12 ? 1 : 0];
      if (acc === "Software" && m % 12 === 0) amt += 360;
      budget.push({ MonthStart: monthStart(m), Account: acc, BudgetAmount: amt });
    }
  }

  // ---------------------------------------------------------------- invoices
  const ir = rng(55441);
  const PAY: Record<number, [number, number]> = { 2: [18, 34], 5: [24, 40], 7: [28, 48], 9: [45, 95] };
  const invoices: Row[] = sales.map((s) => {
    const day = idx(s.OrderDate as string);
    const ck = s.CustomerKey as number;
    const net = r2((s.Quantity as number) * (s.UnitPrice as number) * (1 - (s.Discount as number)));
    const corporate = customer(ck).Segment === "Corporate";
    let paid = day;
    if (corporate) {
      const [lo, hi] = PAY[ck];
      paid = day + lo + Math.floor(ir() * (hi - lo + 1));
    }
    return {
      InvoiceID: `INV${(s.OrderID as string).slice(2)}`,
      OrderID: s.OrderID,
      CustomerKey: ck,
      InvoiceDate: iso(day),
      Terms: corporate ? "Net 30" : "Card",
      DueDate: iso(corporate ? day + 30 : day),
      Amount: net,
      PaidDate: paid <= LAST ? iso(paid) : null,
    };
  });
  // Two of Lena's mid-2024 invoices were never paid.
  invoices
    .filter((v) => v.CustomerKey === 9 && (v.InvoiceDate as string) >= "2024-06-01" && (v.InvoiceDate as string) < "2024-09-01")
    .slice(0, 2)
    .forEach((v) => (v.PaidDate = null));

  // ---------------------------------------------------------------- cash
  type Txn = { day: number; type: string; activity: string; counterparty: string; amount: number; ref: string };
  const tx: Txn[] = [];
  for (const v of invoices) {
    if (v.PaidDate) tx.push({ day: idx(v.PaidDate as string), type: "Customer receipt", activity: "Operating", counterparty: customer(v.CustomerKey as number).Customer as string, amount: v.Amount as number, ref: v.InvoiceID as string });
  }
  for (const po of purchaseOrders) {
    if (po.PaidDate) tx.push({ day: idx(po.PaidDate as string), type: "Supplier payment", activity: "Operating", counterparty: po.Supplier as string, amount: -r2((po.Units as number) * (po.UnitCost as number)), ref: po.PONumber as string });
  }
  for (const e of expenses) {
    if (e.PaidDate) tx.push({ day: idx(e.PaidDate as string), type: "Operating expense", activity: "Operating", counterparty: e.Vendor as string, amount: -(e.Amount as number), ref: e.ExpenseID as string });
  }
  tx.push({ day: idx("2023-02-10"), type: "Equipment", activity: "Investing", counterparty: "TillTech", amount: -2500, ref: "CAPEX-01" });
  tx.push({ day: idx("2024-05-06"), type: "Equipment", activity: "Investing", counterparty: "ShopFit Interiors", amount: -6000, ref: "CAPEX-02" });
  tx.push({ day: idx("2023-04-03"), type: "Loan drawdown", activity: "Financing", counterparty: "Metro Bank", amount: 15000, ref: "LOAN-01" });
  for (let m = 6; m < 24; m++) tx.push({ day: dayOfMonth(m, 5), type: "Loan repayment", activity: "Financing", counterparty: "Metro Bank", amount: -550, ref: "LOAN-01" });

  // Opening balance: enough that cash dips close to (but not below) zero.
  tx.sort((a, b) => a.day - b.day || b.amount - a.amount);
  let bal = 0;
  let low = Infinity;
  for (const t of tx) {
    bal += t.amount;
    low = Math.min(low, bal);
  }
  const opening = Math.max(5000, Math.ceil((1200 - low) / 500) * 500);
  tx.unshift({ day: 0, type: "Opening balance", activity: "Opening", counterparty: "Metro Bank", amount: opening, ref: "OPEN" });

  const cash: Row[] = tx.map((t, n) => ({
    TxnID: `T${String(n + 1).padStart(5, "0")}`,
    TxnDate: iso(t.day),
    Type: t.type,
    Activity: t.activity,
    Counterparty: t.counterparty,
    Amount: r2(t.amount),
    Reference: t.ref,
  }));

  void product;
  return { inventory, purchaseOrders, forecast, accounts, expenses, budget, invoices, cash };
}
