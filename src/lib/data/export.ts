/**
 * Builds the downloadable dataset: one CSV per table, and an .xlsx workbook
 * with one sheet per table (plus an About sheet). Server-side only.
 */
import { deflateRawSync } from "node:zlib";
import { RELATIONSHIPS, TABLES, type SourceTable } from "./model";

export const WORKBOOK_NAME = "pedal-and-co.xlsx";

export function tableToCsv(t: SourceTable): string {
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [t.columns.map((c) => c.name).join(","), ...t.rows.map((r) => t.columns.map((c) => esc(r[c.name])).join(","))];
  return lines.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- zip

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  // 2024-12-31 00:00 in DOS date/time format.
  const dosTime = 0;
  const dosDate = ((2024 - 1980) << 9) | (12 << 5) | 31;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const comp = new Uint8Array(deflateRawSync(f.data, { level: 9 }));
    const crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0, true);
    local.setUint16(8, 8, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, comp.length, true);
    local.setUint32(22, f.data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, comp);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0, true);
    cd.setUint16(10, 8, true);
    cd.setUint16(12, dosTime, true);
    cd.setUint16(14, dosDate, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, comp.length, true);
    cd.setUint32(24, f.data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + comp.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of all) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

// ---------------------------------------------------------------- xlsx

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function colLetter(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const STYLE_HEADER = 1;
const STYLE_DATE = 2;
const STYLE_WRAP = 3;

function cell(ref: string, v: unknown, type: string, style?: number): string {
  if (v === null || v === undefined || v === "") return "";
  const s = style ? ` s="${style}"` : "";
  if (type === "date" && typeof v === "string") return `<c r="${ref}"${s}><v>${(Date.parse(v + "T00:00:00Z") - EXCEL_EPOCH) / 86400000}</v></c>`;
  if (typeof v === "number") return `<c r="${ref}"${s}><v>${v}</v></c>`;
  if (typeof v === "boolean") return `<c r="${ref}" t="b"${s}><v>${v ? 1 : 0}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEsc(String(v))}</t></is></c>`;
}

function sheetXml(header: string[], rows: { v: unknown; type: string; style?: number }[][], widths: number[], freeze = true): string {
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  out.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
  if (freeze) out.push('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>');
  out.push("<cols>" + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>");
  out.push("<sheetData>");
  out.push(`<row r="1">${header.map((h, i) => cell(`${colLetter(i)}1`, h, "text", STYLE_HEADER)).join("")}</row>`);
  rows.forEach((r, ri) => {
    out.push(`<row r="${ri + 2}">${r.map((c, ci) => cell(`${colLetter(ci)}${ri + 2}`, c.v, c.type, c.style ?? (c.type === "date" ? STYLE_DATE : undefined))).join("")}</row>`);
  });
  out.push("</sheetData>");
  if (header.length) out.push(`<autoFilter ref="A1:${colLetter(header.length - 1)}${rows.length + 1}"/>`);
  out.push("</worksheet>");
  return out.join("");
}

function aboutRows(): { v: unknown; type: string; style?: number }[][] {
  const rows: [string, string][] = [
    ["Dataset", "Pedal & Co — a small bike shop, 1 Jan 2023 to 31 Dec 2024. Generated for PBI Quest; every table reconciles with the others."],
    ["How to use", "Power BI Desktop: Get data → Excel workbook (or Web, with this file's URL) → tick all sheets → Transform data or Load. Then create the relationships listed below in Model view."],
    ["", ""],
  ];
  for (const t of TABLES) rows.push([t.name, `${t.description} ${t.rows.length} rows.`]);
  rows.push(["", ""]);
  rows.push(["Relationships", "Many side → one side (dashed = create as inactive)"]);
  for (const r of RELATIONSHIPS) rows.push(["", `${r.from.table}[${r.from.column}] → ${r.to.table}[${r.to.column}]${r.active ? "" : "  (inactive)"}`]);
  return rows.map(([a, b]) => [
    { v: a, type: "text" },
    { v: b, type: "text", style: STYLE_WRAP },
  ]);
}

export function buildWorkbook(): Uint8Array {
  const sheets: { name: string; xml: string }[] = [];
  sheets.push({ name: "About", xml: sheetXml(["Item", "Details"], aboutRows(), [18, 110], false) });
  for (const t of TABLES) {
    const header = t.columns.map((c) => c.name);
    const rows = t.rows.map((r) => t.columns.map((c) => ({ v: r[c.name], type: c.type })));
    const widths = t.columns.map((c) => Math.max(10, Math.min(28, c.name.length + 4, c.type === "date" ? 13 : 28)));
    sheets.push({ name: t.name, xml: sheetXml(header, rows, widths) });
  }

  return packWorkbook(sheets);
}

/** Zip sheets into an .xlsx package (shared styles: 1 bold, 2 date, 3 wrap, 4 #,##0.00, 5 bold #,##0.00). */
function packWorkbook(sheets: { name: string; xml: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") +
    "</Types>";
  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    "</Relationships>";
  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    "<sheets>" +
    sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") +
    "</sheets></workbook>";
  const workbookRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    "</Relationships>";
  const styles =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="6">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' +
    "</cellXfs>" +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    "</styleSheet>";

  return zip([
    { name: "[Content_Types].xml", data: enc.encode(contentTypes) },
    { name: "_rels/.rels", data: enc.encode(rootRels) },
    { name: "xl/workbook.xml", data: enc.encode(workbook) },
    { name: "xl/_rels/workbook.xml.rels", data: enc.encode(workbookRels) },
    { name: "xl/styles.xml", data: enc.encode(styles) },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc.encode(s.xml) })),
  ]);
}

// ---------------------------------------------------------------- a messy, real-world report

export const REPORT_NAME = "monthly-report.xlsx";
const STYLE_NUM = 4;
const STYLE_NUM_BOLD = 5;

type GridCell = { v: unknown; type: string; style?: number } | null;

/** A sheet from a full grid (row 1 first); null cells and empty rows are left blank. */
function gridSheetXml(grid: GridCell[][], widths: number[]): string {
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'];
  out.push("<cols>" + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>");
  out.push("<sheetData>");
  grid.forEach((r, ri) => {
    const cells = r.map((c, ci) => (c ? cell(`${colLetter(ci)}${ri + 1}`, c.v, c.type, c.style ?? (c.type === "date" ? STYLE_DATE : undefined)) : "")).join("");
    if (cells) out.push(`<row r="${ri + 1}">${cells}</row>`);
  });
  out.push("</sheetData></worksheet>");
  return out.join("");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Net revenue (after discount) by category and month for a year, rounded to 2 decimals. */
export function monthlyNetRevenue(year: number): Map<string, (number | null)[]> {
  const product = new Map(TABLES.find((t) => t.name === "Product")!.rows.map((r) => [r.ProductKey, String(r.Category)]));
  const out = new Map<string, number[]>();
  for (const r of TABLES.find((t) => t.name === "Sales")!.rows) {
    const d = String(r.OrderDate);
    if (!d.startsWith(String(year))) continue;
    const cat = product.get(r.ProductKey)!;
    if (!out.has(cat)) out.set(cat, Array(12).fill(0));
    out.get(cat)![Number(d.slice(5, 7)) - 1] += Number(r.Quantity) * Number(r.UnitPrice) * (1 - Number(r.Discount));
  }
  return new Map([...out.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, v.map((x) => (x === 0 ? null : Math.round(x * 100) / 100))]));
}

/**
 * The kind of workbook people actually email around: a title block above the
 * header, a Total row and footnotes; a table that starts at B3; numbers and
 * dates stored as text; inconsistent labels. Used by the Python + Excel lessons.
 */
export function buildReportWorkbook(): Uint8Array {
  const sheets: { name: string; xml: string }[] = [];
  const txt = (v: unknown, style?: number): GridCell => ({ v, type: "text", style });
  const num = (v: number | null, style = STYLE_NUM): GridCell => (v === null ? null : { v, type: "number", style });

  // 1. Monthly report: title block, header on row 4, Total row, footnote.
  const rev = monthlyNetRevenue(2024);
  const grid: GridCell[][] = [
    [txt("Pedal & Co: net revenue by category, 2024", STYLE_HEADER)],
    [txt("Exported from the till system on 3 Jan 2025. Net of discounts.")],
    [],
    [txt("Category", STYLE_HEADER), ...MONTHS.map((m) => txt(m, STYLE_HEADER)), txt("Total", STYLE_HEADER)],
  ];
  const totals = Array(12).fill(0);
  for (const [cat, vals] of rev) {
    vals.forEach((v, i) => (totals[i] += v ?? 0));
    grid.push([txt(cat), ...vals.map((v) => num(v)), num(Math.round(vals.reduce<number>((a, b) => a + (b ?? 0), 0) * 100) / 100)]);
  }
  grid.push([txt("Total", STYLE_HEADER), ...totals.map((v) => num(Math.round(v * 100) / 100, STYLE_NUM_BOLD)), num(Math.round(totals.reduce((a, b) => a + b, 0) * 100) / 100, STYLE_NUM_BOLD)]);
  grid.push([]);
  grid.push([txt("Source: POS export. A blank cell means no sales that month.")]);
  sheets.push({ name: "Monthly report", xml: gridSheetXml(grid, [16, ...MONTHS.map(() => 11), 12]) });

  // 2. Targets: a small table that starts at B3 under a title.
  const targets = TABLES.find((t) => t.name === "Targets")!;
  const tgrid: GridCell[][] = [[txt("2024 targets by category (set in January)", STYLE_HEADER)], []];
  tgrid.push([null, ...targets.columns.map((c) => txt(c.name, STYLE_HEADER))]);
  for (const r of targets.rows) tgrid.push([null, ...targets.columns.map((c) => (typeof r[c.name] === "number" ? num(r[c.name] as number) : txt(r[c.name])))]);
  sheets.push({ name: "Targets", xml: gridSheetXml(tgrid, [4, ...targets.columns.map(() => 14)]) });

  // 3. Returns log: typed in by hand, so text numbers, d/m/y text dates and messy labels.
  const returns: [string, string, string, string][] = [
    ["05/02/2024", "Helmet", "1,250.00", "Damaged"],
    ["12/02/2024", "Jersey", "640.00", " damaged"],
    ["03/03/2024", "City Bike", "18,999.00", "Wrong size"],
    ["17/03/2024", "Gloves", "420.00", "wrong size "],
    ["02/04/2024", "Lights", "780.00", "Changed mind"],
    ["21/04/2024", "Helmet", "1,250.00", "DAMAGED"],
    ["09/05/2024", "Lock", "560.00", "Changed mind"],
    ["30/05/2024", "Jacket", "2,150.00", "Wrong size"],
    ["14/06/2024", "Bottle", "180.00", "Damaged"],
    ["28/06/2024", "Road Bike", "34,500.00", "damaged"],
  ];
  const rgrid: GridCell[][] = [[txt("Date", STYLE_HEADER), txt("Product", STYLE_HEADER), txt("Refund", STYLE_HEADER), txt("Reason", STYLE_HEADER)], ...returns.map((r) => r.map((v) => txt(v)))];
  sheets.push({ name: "Returns log", xml: gridSheetXml(rgrid, [12, 14, 12, 16]) });

  return packWorkbook(sheets);
}
