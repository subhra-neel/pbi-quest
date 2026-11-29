/** R snippets shared by the browser runner and the test harness, so both behave identically. */
import { TABLES } from "@/lib/data/model";

/** R packages a piece of code needs beyond base R (installed into webR on first use). */
export function rPackagesFor(code: string): string[] {
  return /library\(\s*ggplot2\s*\)|\bggplot\s*\(|\bscales::/.test(code) ? ["ggplot2"] : [];
}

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
.pbi_expect <- function(ok, msg) {
  if (!isTRUE(all(ok))) stop(structure(class = c("pbi_check", "error", "condition"), list(message = msg, call = NULL)))
  invisible(TRUE)
}
# ggplot2 inspection helpers for chart checks. They work with ggplot2 3.x (S3 lists) and 4.x (S7 objects).
.gg_is <- function(p) inherits(p, "ggplot") || inherits(p, "ggplot2::ggplot")
.gg_part <- function(p, s) {
  v <- tryCatch(eval(call("@", p, as.name(s))), error = function(e) NULL)
  if (is.null(v)) v <- tryCatch(p[[s]], error = function(e) NULL)
  v
}
.gg_geoms <- function(p) vapply(.gg_part(p, "layers"), function(l) class(l$geom)[1], "")
.gg_layer_data <- function(p, geoms) {
  i <- which(.gg_geoms(p) %in% geoms)[1]
  if (is.na(i)) NULL else ggplot2::layer_data(p, i)
}
.gg_all_layer_data <- function(p, geoms) lapply(which(.gg_geoms(p) %in% geoms), function(i) ggplot2::layer_data(p, i))
.gg_horizontal <- function(d) isTRUE(d$flipped_aes[1])
.gg_size <- function(d) if (.gg_horizontal(d)) abs(d$xmax - d$xmin) else abs(d$ymax - d$ymin)
.gg_signed <- function(d) if (.gg_horizontal(d)) d$xmin + d$xmax else d$ymin + d$ymax
.gg_sorted <- function(d) {
  v <- .gg_size(d)[order(if (.gg_horizontal(d)) d$y else d$x)]
  !is.unsorted(v) || !is.unsorted(base::rev(v))
}
.gg_title <- function(p) {
  l <- tryCatch(ggplot2::get_labs(p), error = function(e) .gg_part(p, "labels"))
  t <- l[["title"]]
  if (is.null(t)) "" else paste(as.character(t), collapse = " ")
}
.gg_has_theme <- function(p) length(.gg_part(p, "theme")) > 0
.gg_blank <- function(p, els) {
  th <- .gg_part(p, "theme")
  any(vapply(els, function(e) any(grepl("element_blank", class(tryCatch(th[[e]], error = function(err) NULL)))), TRUE))
}
.gg_zero_line <- function(p) {
  ds <- .gg_all_layer_data(p, c("GeomVline", "GeomHline"))
  any(vapply(ds, function(d) any(abs(c(d$xintercept, d$yintercept)) < 1e-9), TRUE))
}
.gg_custom_labels <- function(p, aes) {
  sc <- tryCatch(.gg_part(p, "scales")$get_scales(aes), error = function(e) NULL)
  !is.null(sc) && !inherits(sc$labels, "waiver")
}
.gg_greyish <- function(x) { m <- col2rgb(x) / 255; apply(m, 2, function(v) max(v) - min(v) < 0.12) }
${loads.join("\n")}
`;
}

export function rSetupCode(dataset: string, resultVar: string): string {
  return `
# Start every run clean: no plot settings or variables left over from the last one.
try(grDevices::graphics.off(), silent = TRUE)
rm(list = ls(envir = globalenv()), envir = globalenv())
for (.n in names(.pbi_tables)) assign(.n, .pbi_tables[[.n]], envir = globalenv())
dataset <- .pbi_tables[["${dataset}"]]
if (exists("${resultVar}", envir = globalenv(), inherits = FALSE)) rm("${resultVar}", envir = globalenv())
unlink(c("/tmp/__out.csv", "/tmp/__out.txt", "/tmp/__chk.txt"))
`;
}

/** Appended to the learner's code (same run, so the chart device is still open). Writes the first failure to /tmp/__chk.txt. */
export function rCheckCode(check: string): string {
  return `
.pbi_chk <- tryCatch({
${check}
  ""
}, pbi_check = function(e) conditionMessage(e),
   error = function(e) paste0("The checker couldn't read your chart (", conditionMessage(e), ")."))
writeLines(.pbi_chk, "/tmp/__chk.txt")
invisible(NULL)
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
