import type { Metadata } from "next";
import { RELATIONSHIPS, TABLES } from "@/lib/data/model";
import { DataPreview } from "@/components/data-preview";

export const metadata: Metadata = { title: "Data model" };

const POS: Record<string, { x: number; y: number }> = {
  Product: { x: 30, y: 30 },
  Date: { x: 345, y: 10 },
  Customer: { x: 660, y: 30 },
  Sales: { x: 345, y: 300 },
  Targets: { x: 30, y: 360 },
  RawOrders: { x: 660, y: 360 },
};
const W = 210;
const ROW = 19;
const HEAD = 30;

function height(name: string) {
  return HEAD + TABLES.find((t) => t.name === name)!.columns.length * ROW + 8;
}

function colY(table: string, col: string) {
  const t = TABLES.find((x) => x.name === table)!;
  return POS[table].y + HEAD + t.columns.findIndex((c) => c.name === col) * ROW + ROW / 2 + 4;
}

export default function ModelPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[2rem] font-bold">The practice model</h1>
        <p className="max-w-[68ch] text-muted">
          Pedal &amp; Co, a small bike shop. Sales is the fact table; Product, Customer and Date describe it. Filters flow from the one side (1) to the many side (✱). The dashed line is the inactive ShipDate relationship that USERELATIONSHIP can switch on.
        </p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface p-3" style={{ boxShadow: "var(--shadow)" }}>
        <svg viewBox="0 0 900 600" className="min-w-[640px]" role="img" aria-label="Diagram of tables and relationships">
          {RELATIONSHIPS.map((r, i) => {
            const fromRight = POS[r.to.table].x > POS[r.from.table].x + 50;
            const fromLeft = POS[r.to.table].x < POS[r.from.table].x - 50;
            const x1 = fromRight ? POS[r.from.table].x + W : fromLeft ? POS[r.from.table].x : POS[r.from.table].x + W / 2 + (r.active ? -30 : 30);
            const y1 = fromRight || fromLeft ? colY(r.from.table, r.from.column) : POS[r.from.table].y;
            const x2 = fromRight ? POS[r.to.table].x : fromLeft ? POS[r.to.table].x + W : POS[r.to.table].x + W / 2 + (r.active ? -30 : 30);
            const y2 = fromRight || fromLeft ? colY(r.to.table, r.to.column) : POS[r.to.table].y + height(r.to.table);
            const mx = (x1 + x2) / 2;
            const d = fromRight || fromLeft ? `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}` : `M ${x1} ${y1} L ${x2} ${y2}`;
            return (
              <g key={i} stroke="var(--muted)" fill="var(--muted)">
                <path d={d} fill="none" strokeWidth="1.6" strokeDasharray={r.active ? undefined : "6 5"} />
                <text x={x1 + (fromRight ? 8 : fromLeft ? -16 : 6)} y={y1 + (fromRight || fromLeft ? -6 : -8)} fontSize="15" stroke="none" fontFamily="var(--font-mono)">✱</text>
                <text x={x2 + (fromRight ? -14 : fromLeft ? 6 : 6)} y={y2 + (fromRight || fromLeft ? -6 : 16)} fontSize="13" stroke="none" fontFamily="var(--font-mono)" fontWeight="700">1</text>
              </g>
            );
          })}
          {TABLES.map((t) => {
            const p = POS[t.name];
            const fact = t.name === "Sales";
            const loose = t.name === "Targets" || t.name === "RawOrders";
            return (
              <g key={t.name}>
                <rect x={p.x} y={p.y} width={W} height={height(t.name)} rx="10" fill="var(--surface)" stroke={fact ? "var(--ink)" : "var(--line-strong)"} strokeWidth={fact ? 2 : 1.2} strokeDasharray={loose ? "4 4" : undefined} />
                <path d={`M ${p.x} ${p.y + 10} a 10 10 0 0 1 10 -10 h ${W - 20} a 10 10 0 0 1 10 10 v ${HEAD - 10} h ${-W} z`} fill={fact ? "var(--ink)" : "var(--sunk)"} />
                <text x={p.x + 12} y={p.y + 20} fontSize="14" fontWeight="700" fill={fact ? "var(--surface)" : "var(--ink)"} fontFamily="var(--font-display)">
                  {t.name}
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
      </div>
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <p className="rounded-xl border border-line bg-surface p-4">
          <span className="font-semibold">Targets</span> isn&rsquo;t related to anything — it&rsquo;s a wide table (one column per quarter) used for unpivoting in Power Query and for TREATAS in DAX.
        </p>
        <p className="rounded-xl border border-line bg-surface p-4">
          <span className="font-semibold">RawOrders</span> is a messy export for cleaning practice: stray spaces, mixed case, text amounts, and a Region column that needs filling down.
        </p>
      </div>
      <DataPreview tables={TABLES.map((t) => t.name)} rows={12} defaultOpen />
    </div>
  );
}
