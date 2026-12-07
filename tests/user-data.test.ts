import { afterAll, describe, expect, test } from "vitest";
import { createRequire } from "node:module";
import { guessType, parseDelimited, profileTable, starterCode, tableFromGrid, tableNameFrom } from "@/lib/user-data";
import { setUserTables, TABLES } from "@/lib/data/model";
import { runDaxPure, runMPure } from "@/lib/engines/pure";
import { createDatabase, runSqlOn } from "@/lib/engines/sql/core";
import { tableToCsv, tableToTsv } from "@/lib/export";

const require = createRequire(import.meta.url);

const CSV = `Region;Sales Rep;Order Date;Amount;Units;Paid
North;Asha;03/02/2024;"1,250.50";5;yes
South;Ben;15/02/2024;980;3;no
North;Asha;20/03/2024;2100;8;yes
West;"Lee, J";01/04/2024;;2;no
`;

describe("reading your own data", () => {
  test("parses delimiters, quotes and embedded separators", () => {
    const g = parseDelimited(CSV);
    expect(g.length).toBe(5);
    expect(g[0]).toEqual(["Region", "Sales Rep", "Order Date", "Amount", "Units", "Paid"]);
    expect(g[4][1]).toBe("Lee, J");
    expect(parseDelimited("a,b\r\n1,\"x\"\"y\"\r\n")[1]).toEqual(["1", 'x"y']);
    expect(parseDelimited("a\tb\n1\t2")[1]).toEqual(["1", "2"]);
  });

  test("guesses types, including day/month dates and thousands separators", () => {
    expect(guessType(["1", "2", ""])).toEqual({ type: "int" });
    expect(guessType(["1,250.50", "980"])).toEqual({ type: "number" });
    expect(guessType(["03/02/2024", "15/02/2024"])).toEqual({ type: "date", dateOrder: "dmy" });
    expect(guessType(["02/15/2024", "03/02/2024"])).toEqual({ type: "date", dateOrder: "mdy" });
    expect(guessType(["2024-01-31"])).toEqual({ type: "date" });
    expect(guessType(["yes", "No"])).toEqual({ type: "bool" });
    expect(guessType(["A1", "2"])).toEqual({ type: "text" });
  });

  test("builds a typed table with notes", () => {
    const { table, notes } = tableFromGrid("Orders", parseDelimited(CSV), "orders.csv");
    expect(table.columns.map((c) => c.type)).toEqual(["text", "text", "date", "number", "int", "bool"]);
    expect(table.rows[0]["Order Date"]).toBe("2024-02-03");
    expect(table.rows[0].Amount).toBe(1250.5);
    expect(table.rows[3].Amount).toBeNull();
    expect(notes.join(" ")).toMatch(/day\/month\/year/);
  });

  test("safe, unique table names", () => {
    expect(tableNameFrom("sales 2024 (final).csv")).toBe("sales_2024_final");
    expect(tableNameFrom("2024.xlsx")).toBe("T_2024");
    expect(tableNameFrom("Sales.csv")).toBe("Sales_2");
    expect(tableNameFrom("orders.csv", ["orders"])).toBe("orders_2");
  });

  test("profile describes every column", () => {
    const { table } = tableFromGrid("Orders", parseDelimited(CSV), "orders.csv");
    const p = profileTable(table);
    const amount = p.rows.find((r) => r[0] === "Amount")!;
    expect(amount.slice(1, 7)).toEqual(["Decimal", 3, 1, 3, 980, 2100]);
  });
});

describe("every engine can query your table", () => {
  const { table } = tableFromGrid("Orders", parseDelimited(CSV), "orders.csv");
  setUserTables([table]);
  afterAll(() => setUserTables([]));

  test("starter SQL", async () => {
    const SQL = await require("sql.js")();
    const db = createDatabase(SQL);
    const r = runSqlOn(db, starterCode("sql", table));
    db.close();
    expect(r.columns).toEqual(["Region", "Total", "Rows"]);
    expect(r.rows[0]).toEqual(["North", 3350.5, 2]);
  });

  test("starter DAX query", () => {
    const r = runDaxPure(starterCode("dax", table), {});
    expect(r.ok, r.error).toBe(true);
    expect(r.table!.rows[0]).toEqual(["North", 3350.5, 2]);
  });

  test("starter M", () => {
    const r = runMPure(starterCode("m", table));
    expect(r.ok, r.error).toBe(true);
    expect(r.table!.rows[0]).toEqual(["North", 3350.5, 2]);
  });

  test("removing your tables leaves the practice model as it was", () => {
    setUserTables([]);
    expect(TABLES.some((t) => t.area === "user")).toBe(false);
    setUserTables([table]);
  });
});

describe("export", () => {
  const t = { columns: ["Name", "Value"], rows: [["A, B", 1.5], ["C", null]], totalRow: ["Total", 1.5] };
  test("CSV quotes and includes the total", () => {
    expect(tableToCsv(t)).toBe('Name,Value\r\n"A, B",1.5\r\nC,\r\nTotal,1.5');
  });
  test("TSV for Excel", () => {
    expect(tableToTsv(t).split("\n")[1]).toBe("A, B\t1.5");
  });
});
