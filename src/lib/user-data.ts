/**
 * Your own data: CSV / TSV / Excel files read in the browser, turned into
 * tables every engine can query (DAX, M, SQL, Python, R), and kept in this
 * browser's IndexedDB. Nothing is uploaded.
 */
import { TABLES, type Cell, type ColType, type Row, type SourceTable } from "@/lib/data/model";

export const MAX_ROWS = 100_000;
export const MAX_BYTES = 25 * 1024 * 1024;

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

/** RFC 4180 CSV with the delimiter detected from the first line (comma, semicolon, tab or pipe). */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.slice(0, src.search(/\r?\n/) === -1 ? src.length : src.search(/\r?\n/));
  const counts = [",", ";", "\t", "|"].map((d) => [d, firstLine.split(d).length - 1] as const);
  const delim = counts.sort((a, b) => b[1] - a[1])[0][1] > 0 ? counts[0][0] : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }
  return rows;
}

/** A safe table name: letters, digits and _, not starting with a digit, not clashing with a practice table. */
export function tableNameFrom(raw: string, taken: string[] = []): string {
  let n = raw.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  if (!n) n = "MyData";
  if (/^\d/.test(n)) n = "T_" + n;
  const lower = new Set([...taken, ...TABLES.filter((t) => t.area !== "user").map((t) => t.name)].map((x) => x.toLowerCase()));
  let name = n;
  for (let i = 2; lower.has(name.toLowerCase()); i++) name = `${n}_${i}`;
  return name;
}

function columnNames(header: string[]): string[] {
  const seen = new Map<string, number>();
  return header.map((h, i) => {
    let n = String(h ?? "").trim().replace(/[[\]"]/g, "") || `Column${i + 1}`;
    const k = n.toLowerCase();
    const c = seen.get(k) ?? 0;
    seen.set(k, c + 1);
    if (c) n = `${n}_${c + 1}`;
    return n;
  });
}

const NUM = /^[-+]?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$|^[-+]?\.\d+$/;
const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ][\d:.]+Z?)?$/;
const SLASH = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/;
const BOOL = /^(true|false|yes|no)$/i;

const pad = (n: number) => String(n).padStart(2, "0");
function validDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
}

export interface TypeGuess {
  type: ColType;
  /** For slash dates: which order was used. */
  dateOrder?: "dmy" | "mdy";
}

/** Guess a column's type from its text values (blanks ignored). */
export function guessType(values: string[]): TypeGuess {
  const vals = values.map((v) => v.trim()).filter((v) => v !== "");
  if (!vals.length) return { type: "text" };
  if (vals.every((v) => BOOL.test(v))) return { type: "bool" };
  if (vals.every((v) => NUM.test(v))) return { type: vals.every((v) => !v.includes(".")) ? "int" : "number" };
  if (vals.every((v) => ISO.test(v))) return { type: "date" };
  if (vals.every((v) => SLASH.test(v))) {
    const firstOver12 = vals.some((v) => Number(v.match(SLASH)![1]) > 12);
    const secondOver12 = vals.some((v) => Number(v.match(SLASH)![2]) > 12);
    if (firstOver12 && secondOver12) return { type: "text" };
    return { type: "date", dateOrder: secondOver12 ? "mdy" : "dmy" };
  }
  return { type: "text" };
}

function convert(v: string, g: TypeGuess): Cell {
  const s = v.trim();
  if (s === "") return null;
  switch (g.type) {
    case "int":
    case "number":
      return Number(s.replace(/,/g, ""));
    case "bool":
      return /^(true|yes)$/i.test(s);
    case "date": {
      const iso = s.match(ISO);
      if (iso) return validDate(+iso[1], +iso[2], +iso[3]);
      const m = s.match(SLASH);
      if (!m) return null;
      let y = +m[3];
      if (y < 100) y += y < 50 ? 2000 : 1900;
      return g.dateOrder === "mdy" ? validDate(y, +m[1], +m[2]) : validDate(y, +m[2], +m[1]);
    }
    default:
      return v;
  }
}

export interface LoadedTable {
  table: SourceTable;
  notes: string[];
}

/** Turn a grid of text (first row = headers) into a typed table. */
export function tableFromGrid(name: string, grid: string[][], source: string): LoadedTable {
  const notes: string[] = [];
  if (!grid.length) throw new Error("The file is empty.");
  const width = Math.max(...grid.slice(0, 50).map((r) => r.length));
  const header = columnNames([...grid[0], ...Array(Math.max(0, width - grid[0].length)).fill("")]);
  let body = grid.slice(1);
  if (body.length > MAX_ROWS) {
    notes.push(`Only the first ${MAX_ROWS.toLocaleString("en-US")} of ${body.length.toLocaleString("en-US")} rows were loaded, to keep the browser responsive.`);
    body = body.slice(0, MAX_ROWS);
  }
  const guesses = header.map((_, i) => guessType(body.map((r) => r[i] ?? "")));
  guesses.forEach((g, i) => {
    if (g.dateOrder === "dmy") notes.push(`${header[i]}: dates read as day/month/year.`);
    if (g.dateOrder === "mdy") notes.push(`${header[i]}: dates read as month/day/year.`);
  });
  const rows: Row[] = body.map((r) => Object.fromEntries(header.map((h, i) => [h, convert(r[i] ?? "", guesses[i])])));
  return {
    table: {
      name,
      description: `Your data, from ${source}`,
      area: "user",
      columns: header.map((h, i) => ({ name: h, type: guesses[i].type })),
      rows,
    },
    notes,
  };
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

type SheetJS = {
  read: (data: ArrayBuffer, opts: object) => { SheetNames: string[]; Sheets: Record<string, unknown> };
  utils: { sheet_to_json: (ws: unknown, opts: object) => unknown[][] };
};

const XLSX_URLS = ["https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js", "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"];

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      s.remove();
      reject(new Error(src));
    };
    document.head.appendChild(s);
  });
}

let xlsxPromise: Promise<SheetJS> | null = null;
/** The Excel reader (SheetJS), loaded on first use, with a second source if the first is unreachable. */
function loadSheetJS(): Promise<SheetJS> {
  if (!xlsxPromise) {
    xlsxPromise = (async () => {
      const w = window as unknown as { XLSX?: SheetJS };
      for (const url of XLSX_URLS) {
        if (w.XLSX) break;
        await loadScriptOnce(url).catch(() => undefined);
      }
      if (!w.XLSX) throw new Error("Couldn't load the Excel reader. Check your connection, or save the sheet as CSV (File → Save As → CSV).");
      return w.XLSX;
    })();
    xlsxPromise.catch(() => (xlsxPromise = null));
  }
  return xlsxPromise;
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return isNaN(v.getTime()) ? "" : `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  return String(v);
}

/** Read a CSV/TSV/Excel file into one table per sheet. */
export async function readFile(file: File, taken: string[]): Promise<LoadedTable[]> {
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is ${(file.size / 1024 / 1024).toFixed(0)} MB; the limit here is ${MAX_BYTES / 1024 / 1024} MB. Filter or aggregate it first (Power Query is great for that).`);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (["xlsx", "xlsm", "xls", "xlsb", "ods"].includes(ext)) {
    const XLSX = await loadSheetJS();
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const out: LoadedTable[] = [];
    const names = [...taken];
    for (const sheet of wb.SheetNames) {
      const grid = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, raw: true, defval: "", blankrows: false }).map((r) => r.map(cellText));
      if (!grid.length || grid.every((r) => r.every((c) => c === ""))) continue;
      const base = wb.SheetNames.length > 1 ? `${file.name.replace(/\.[^.]+$/, "")}_${sheet}` : file.name;
      const name = tableNameFrom(base, names);
      names.push(name);
      out.push(tableFromGrid(name, grid, `${file.name} › ${sheet}`));
    }
    if (!out.length) throw new Error(`${file.name} has no data.`);
    return out;
  }
  if (["csv", "tsv", "txt"].includes(ext) || file.type.startsWith("text/")) {
    const grid = parseDelimited(await file.text());
    return [tableFromGrid(tableNameFrom(file.name, taken), grid, file.name)];
  }
  throw new Error(`${file.name}: use a CSV, TSV or Excel file.`);
}

// ---------------------------------------------------------------------------
// Keeping it in this browser (IndexedDB)
// ---------------------------------------------------------------------------

const DB = "pbi-quest-data";
const STORE = "tables";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "name" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSaved(): Promise<SourceTable[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result as SourceTable[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveAll(tables: SourceTable[]): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const st = tx.objectStore(STORE);
      st.clear();
      for (const t of tables) st.put(t);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Profiling
// ---------------------------------------------------------------------------

/** One row per column: type, filled, blanks, distinct, min, max, average, most common value. */
export function profileTable(t: SourceTable): { columns: string[]; rows: Cell[][] } {
  const rows = t.columns.map((c) => {
    const vals = t.rows.map((r) => r[c.name]).filter((v) => v !== null && v !== undefined && v !== "");
    const distinct = new Set(vals.map(String));
    const nums = vals.filter((v): v is number => typeof v === "number");
    let min: Cell = null;
    let max: Cell = null;
    let mean: Cell = null;
    if (nums.length) {
      min = nums.reduce((a, b) => (b < a ? b : a));
      max = nums.reduce((a, b) => (b > a ? b : a));
      mean = Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
    } else if (c.type === "date" && vals.length) {
      const s = vals.map(String).sort();
      min = s[0];
      max = s[s.length - 1];
    }
    const counts = new Map<string, number>();
    for (const v of vals) counts.set(String(v), (counts.get(String(v)) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const label = { int: "Whole number", number: "Decimal", text: "Text", date: "Date", bool: "True/False" }[c.type];
    return [c.name, label, vals.length, t.rows.length - vals.length, distinct.size, min, max, mean, top ? `${top[0]} (${top[1]})` : null];
  });
  return { columns: ["Column", "Type", "Filled", "Blank", "Distinct", "Min", "Max", "Average", "Most common"], rows };
}

// ---------------------------------------------------------------------------
// Starter code for a table, per language
// ---------------------------------------------------------------------------

export function starterCode(lang: "dax" | "m" | "sql" | "python" | "r", t: SourceTable): string {
  const cat = t.columns.find((c) => c.type === "text") ?? t.columns.find((c) => c.type === "date") ?? t.columns[0];
  const num = t.columns.find((c) => (c.type === "number" || c.type === "int") && c !== cat);
  const n = t.name;
  if (!num) {
    switch (lang) {
      case "dax":
        return `EVALUATE\nSUMMARIZECOLUMNS(${n}[${cat.name}], "Rows", COUNTROWS(${n}))\nORDER BY [Rows] DESC`;
      case "m":
        return `let\n    Source = ${n},\n    Grouped = Table.Group(Source, {"${cat.name}"}, {{"Rows", each Table.RowCount(_), Int64.Type}}),\n    Sorted = Table.Sort(Grouped, {{"Rows", Order.Descending}})\nin\n    Sorted`;
      case "sql":
        return `SELECT "${cat.name}", COUNT(*) AS Rows\nFROM ${n}\nGROUP BY "${cat.name}"\nORDER BY Rows DESC;`;
      case "python":
        return `# dataset = ${n}\nresult = dataset["${cat.name}"].value_counts().reset_index()`;
      case "r":
        return `# dataset = ${n}\nresult <- as.data.frame(sort(table(dataset[["${cat.name}"]]), decreasing = TRUE))`;
    }
  }
  const total = `Total ${num.name}`;
  switch (lang) {
    case "dax":
      return `EVALUATE\nSUMMARIZECOLUMNS(\n    ${n}[${cat.name}],\n    "${total}", SUM(${n}[${num.name}]),\n    "Rows", COUNTROWS(${n})\n)\nORDER BY [${total}] DESC`;
    case "m":
      return `let\n    Source = ${n},\n    Grouped = Table.Group(Source, {"${cat.name}"}, {{"${total}", each List.Sum([${num.name}]), type number}, {"Rows", each Table.RowCount(_), Int64.Type}}),\n    Sorted = Table.Sort(Grouped, {{"${total}", Order.Descending}})\nin\n    Sorted`;
    case "sql":
      return `SELECT "${cat.name}",\n       SUM("${num.name}") AS Total,\n       COUNT(*) AS Rows\nFROM ${n}\nGROUP BY "${cat.name}"\nORDER BY Total DESC;`;
    case "python":
      return `# dataset = ${n}\nresult = (dataset.groupby("${cat.name}", as_index=False)\n          .agg(Total=("${num.name}", "sum"), Rows=("${num.name}", "size"))\n          .sort_values("Total", ascending=False))\n\nimport matplotlib.pyplot as plt\ntop = result.head(10).iloc[::-1]\nfig, ax = plt.subplots(figsize=(7, 4))\nax.barh(top["${cat.name}"].astype(str), top["Total"], color="#2a63c9")\nax.set_title("${total} by ${cat.name} (top 10)", loc="left")\nax.spines[["top", "right"]].set_visible(False)`;
    case "r":
      return `# dataset = ${n}\nresult <- aggregate(\`${num.name}\` ~ \`${cat.name}\`, data = dataset, FUN = sum)\nresult <- result[order(-result$\`${num.name}\`), ]\n\ntop <- head(result, 10)\npar(las = 1, bty = "n", mar = c(4, 9, 3, 1))\nbarplot(rev(top$\`${num.name}\`), names.arg = rev(top$\`${cat.name}\`), horiz = TRUE, col = "#2a63c9", border = NA,\n        main = "${total} by ${cat.name} (top 10)")`;
  }
}
