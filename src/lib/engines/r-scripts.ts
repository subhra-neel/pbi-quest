/** R snippets shared by the browser runner and the test harness, so both behave identically. */
import { TABLES } from "@/lib/data/model";

export function rLoadCode(): string {
  const loads = TABLES.map((t) => {
    const dates = t.columns.filter((c) => c.type === "date").map((c) => `"${c.name}"`).join(",");
    const bools = t.columns.filter((c) => c.type === "bool").map((c) => `"${c.name}"`).join(",");
    return `.pbi_tables[["${t.name}"]] <- .pbi_load("${t.name}", c(${dates}), c(${bools}))`;
  });
  return `
.pbi_load <- function(name, dates, bools) {
  df <- read.csv(paste0("/tmp/", name, ".csv"), stringsAsFactors = FALSE, check.names = FALSE, na.strings = c(""))
  for (cc in dates) df[[cc]] <- as.Date(df[[cc]])
  for (cc in bools) df[[cc]] <- as.logical(df[[cc]])
  df
}
.pbi_tables <- list()
${loads.join("\n")}
`;
}

export function rSetupCode(dataset: string, resultVar: string): string {
  return `
for (.n in names(.pbi_tables)) assign(.n, .pbi_tables[[.n]], envir = globalenv())
dataset <- .pbi_tables[["${dataset}"]]
if (exists("${resultVar}", envir = globalenv(), inherits = FALSE)) rm("${resultVar}", envir = globalenv())
unlink(c("/tmp/__out.csv", "/tmp/__out.txt"))
`;
}

export function rFinishCode(resultVar: string): string {
  return `
if (exists("${resultVar}", envir = globalenv(), inherits = FALSE)) {
  .r <- get("${resultVar}", envir = globalenv())
  if (inherits(.r, "table")) .r <- as.data.frame(.r, stringsAsFactors = FALSE)
  if (is.atomic(.r) && is.null(dim(.r)) && length(.r) == 1 && is.null(names(.r))) {
    writeLines(format(.r, digits = 15), "/tmp/__out.txt")
  } else {
    if (is.atomic(.r) && is.null(dim(.r))) {
      .r <- if (is.null(names(.r))) data.frame(value = .r) else data.frame(name = names(.r), value = unname(.r), stringsAsFactors = FALSE)
    }
    if (is.matrix(.r)) .r <- as.data.frame(.r)
    write.csv(.r, "/tmp/__out.csv", row.names = FALSE, na = "")
  }
}
`;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cur);
      cur = "";
    } else if (c === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else if (c !== "\r") cur += c;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

export function rCell(s: string): string | number | boolean | null {
  if (s === "" || s === "NA") return null;
  if (s === "TRUE") return true;
  if (s === "FALSE") return false;
  if (/^-?\d+(\.\d+)?(e[-+]?\d+)?$/i.test(s)) return Number(s);
  return s;
}

export function tableCsv(name: string): string {
  const t = TABLES.find((x) => x.name === name)!;
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "boolean" ? (v ? "True" : "False") : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [t.columns.map((c) => c.name).join(","), ...t.rows.map((r) => t.columns.map((c) => esc(r[c.name])).join(","))].join("\n");
}
