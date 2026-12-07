/** Getting results out: CSV download, copy as a table for Excel/PowerPoint, chart as PNG. */
import type { Cell, ResultTable } from "@/lib/engines/types";

const raw = (v: Cell) => (v === null ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v));

function allRows(t: ResultTable): Cell[][] {
  return t.totalRow ? [...t.rows, t.totalRow.map((v, i) => (i === 0 ? "Total" : v))] : t.rows;
}

export function tableToCsv(t: ResultTable): string {
  const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [t.columns.map(esc).join(","), ...allRows(t).map((r) => r.map((v) => esc(raw(v))).join(","))].join("\r\n");
}

export function tableToTsv(t: ResultTable): string {
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, " ");
  return [t.columns.map(clean).join("\t"), ...allRows(t).map((r) => r.map((v) => clean(raw(v))).join("\t"))].join("\n");
}

/** A plain HTML table: pastes as a real table into PowerPoint, Word, Excel and email. */
export function tableToHtml(t: ResultTable, format: (v: Cell) => string): string {
  const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const numeric = t.columns.map((_, i) => t.rows.length > 0 && t.rows.every((r) => r[i] === null || typeof r[i] === "number"));
  const cell = (tag: string, s: string, i: number, extra = "") =>
    `<${tag} style="padding:4px 10px;border-bottom:1px solid #d0d7de;text-align:${numeric[i] ? "right" : "left"};${extra}">${e(s)}</${tag}>`;
  const head = `<tr>${t.columns.map((c, i) => cell("th", c, i, "font-weight:bold;border-bottom:2px solid #1f2328;")).join("")}</tr>`;
  const body = t.rows.map((r) => `<tr>${r.map((v, i) => cell("td", format(v), i)).join("")}</tr>`).join("");
  const total = t.totalRow ? `<tr>${t.totalRow.map((v, i) => cell("td", i === 0 ? "Total" : format(v), i, "font-weight:bold;border-top:2px solid #1f2328;")).join("")}</tr>` : "";
  return `<table style="border-collapse:collapse;font-family:Segoe UI,Arial,sans-serif;font-size:11pt">${head}${body}${total}</table>`;
}

export function download(name: string, data: Blob | string, type = "text/csv;charset=utf-8") {
  const blob = typeof data === "string" ? new Blob(["﻿" + data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadDataUrl(name: string, dataUrl: string) {
  const blob = await (await fetch(dataUrl)).blob();
  download(name, blob);
}

/** Copy as rich HTML (keeps the table when pasted into PowerPoint/Word) plus tab-separated text (Excel). */
export async function copyTable(t: ResultTable, format: (v: Cell) => string): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([tableToHtml(t, format)], { type: "text/html" }),
          "text/plain": new Blob([tableToTsv(t)], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
    await navigator.clipboard.writeText(tableToTsv(t));
    return true;
  } catch {
    return false;
  }
}

/** Copy a chart image so it can be pasted straight onto a slide. */
export async function copyImage(dataUrl: string): Promise<boolean> {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    await navigator.clipboard.write([new ClipboardItem({ [blob.type || "image/png"]: blob })]);
    return true;
  } catch {
    return false;
  }
}
