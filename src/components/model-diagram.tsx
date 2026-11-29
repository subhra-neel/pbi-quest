import { RELATIONSHIPS, TABLES } from "@/lib/data/model";

const W = 210;
const ROW = 19;
const HEAD = 30;

const height = (name: string) => HEAD + TABLES.find((t) => t.name === name)!.columns.length * ROW + 8;

/**
 * A Power BI–style model view. Fact tables sit above or below the dimensions
 * they relate to; lines run from the fact's edge (✱, many) to the dimension's
 * edge (1, one). Dashed lines are inactive relationships.
 */
export function ModelDiagram({ layout, width, height: h, label }: { layout: Record<string, { x: number; y: number }>; width: number; height: number; label: string }) {
  const names = Object.keys(layout);
  const rels = RELATIONSHIPS.filter((r) => names.includes(r.from.table) && names.includes(r.to.table));

  // Spread the connection points along each edge so lines don't stack.
  type End = { rel: number; side: "top" | "bottom"; table: string; otherX: number };
  const ends: End[] = [];
  rels.forEach((r, i) => {
    const f = layout[r.from.table];
    const t = layout[r.to.table];
    const factAbove = f.y < t.y;
    ends.push({ rel: i, table: r.from.table, side: factAbove ? "bottom" : "top", otherX: t.x });
    ends.push({ rel: i, table: r.to.table, side: factAbove ? "top" : "bottom", otherX: f.x });
  });
  const point = new Map<string, { x: number; y: number }>();
  const groups = new Map<string, End[]>();
  for (const e of ends) {
    const k = `${e.table}|${e.side}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  for (const [k, list] of groups) {
    const [table, side] = k.split("|");
    const p = layout[table];
    list.sort((a, b) => a.otherX - b.otherX || a.rel - b.rel);
    list.forEach((e, i) => {
      point.set(`${e.rel}|${table}`, { x: p.x + ((i + 1) * W) / (list.length + 1), y: side === "top" ? p.y : p.y + height(table) });
    });
  }

  return (
    <svg viewBox={`0 0 ${width} ${h}`} className="w-full" style={{ minWidth: Math.min(width, 720) }} role="img" aria-label={label}>
      {rels.map((r, i) => {
        const a = point.get(`${i}|${r.from.table}`)!;
        const b = point.get(`${i}|${r.to.table}`)!;
        const my = (a.y + b.y) / 2;
        const down = a.y < b.y;
        return (
          <g key={i} stroke="var(--muted)" fill="var(--muted)">
            <path d={`M ${a.x} ${a.y} C ${a.x} ${my}, ${b.x} ${my}, ${b.x} ${b.y}`} fill="none" strokeWidth="1.5" strokeDasharray={r.active ? undefined : "6 5"} />
            <text x={a.x + 5} y={a.y + (down ? 15 : -5)} fontSize="13" stroke="none" fontFamily="var(--font-mono)">
              ✱
            </text>
            <text x={b.x + 5} y={b.y + (down ? -5 : 15)} fontSize="12" stroke="none" fontFamily="var(--font-mono)" fontWeight="700">
              1
            </text>
          </g>
        );
      })}
      {names.map((name) => {
        const t = TABLES.find((x) => x.name === name)!;
        const p = layout[name];
        const fact = RELATIONSHIPS.some((r) => r.from.table === name);
        const loose = !RELATIONSHIPS.some((r) => r.from.table === name || r.to.table === name);
        return (
          <g key={name}>
            <rect x={p.x} y={p.y} width={W} height={height(name)} rx="10" fill="var(--surface)" stroke={fact ? "var(--ink)" : "var(--line-strong)"} strokeWidth={fact ? 1.8 : 1.2} strokeDasharray={loose ? "4 4" : undefined} />
            <path d={`M ${p.x} ${p.y + 10} a 10 10 0 0 1 10 -10 h ${W - 20} a 10 10 0 0 1 10 10 v ${HEAD - 10} h ${-W} z`} fill={fact ? "var(--ink)" : "var(--sunk)"} />
            <text x={p.x + 12} y={p.y + 20} fontSize="14" fontWeight="700" fill={fact ? "var(--surface)" : "var(--ink)"} fontFamily="var(--font-display)">
              {name}
            </text>
            <text x={p.x + W - 12} y={p.y + 20} fontSize="11" textAnchor="end" fill={fact ? "var(--surface)" : "var(--muted)"}>
              {t.rows.length} rows
            </text>
            {t.columns.map((c, i) => (
              <g key={c.name}>
                <text x={p.x + 12} y={p.y + HEAD + i * ROW + 17} fontSize="12.5" fill="var(--ink)">
                  {c.name}
                </text>
                <text x={p.x + W - 12} y={p.y + HEAD + i * ROW + 17} fontSize="11" textAnchor="end" fill="var(--muted)" fontFamily="var(--font-mono)">
                  {c.type}
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export const SALES_LAYOUT = {
  Product: { x: 10, y: 10 },
  Date: { x: 345, y: 10 },
  Customer: { x: 680, y: 10 },
  Sales: { x: 345, y: 290 },
  Targets: { x: 10, y: 330 },
  RawOrders: { x: 680, y: 330 },
};

export const PLANNING_LAYOUT = {
  Inventory: { x: 10, y: 10 },
  PurchaseOrders: { x: 270, y: 10 },
  Invoices: { x: 530, y: 10 },
  Product: { x: 10, y: 310 },
  Date: { x: 270, y: 310 },
  Customer: { x: 530, y: 310 },
  Account: { x: 790, y: 310 },
  Forecast: { x: 10, y: 580 },
  CashTransactions: { x: 270, y: 580 },
  Expenses: { x: 530, y: 580 },
  Budget: { x: 790, y: 580 },
};
