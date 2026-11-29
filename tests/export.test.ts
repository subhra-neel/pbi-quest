import { expect, test } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { buildWorkbook, tableToCsv } from "@/lib/data/export";
import { TABLES } from "@/lib/data/model";

const DIR = "/tmp/claude-0/export-test";

test("CSV has a header and one line per row", () => {
  for (const t of TABLES) {
    const lines = tableToCsv(t).trimEnd().split("\r\n");
    expect(lines.length, t.name).toBe(t.rows.length + 1);
    expect(lines[0]).toBe(t.columns.map((c) => c.name).join(","));
  }
});

test("the workbook opens in pandas with every table intact", () => {
  mkdirSync(DIR, { recursive: true });
  const file = `${DIR}/pedal-and-co.xlsx`;
  writeFileSync(file, buildWorkbook());
  const script = `
import pandas as pd, json, sys
x = pd.read_excel(sys.argv[1], sheet_name=None)
print(json.dumps({k: [len(v), list(map(str, v.columns)), str(v.dtypes.iloc[0])] for k, v in x.items()}))
`;
  let out: string;
  try {
    out = execFileSync("python3", ["-c", script, file]).toString();
  } catch (e) {
    const msg = String((e as Error).message);
    if (/No module named 'openpyxl'/.test(msg)) return; // optional local dependency
    throw e;
  }
  const info = JSON.parse(out) as Record<string, [number, string[], string]>;
  expect(Object.keys(info)).toEqual(["About", ...TABLES.map((t) => t.name)]);
  for (const t of TABLES) {
    expect(info[t.name][0], t.name).toBe(t.rows.length);
    expect(info[t.name][1], t.name).toEqual(t.columns.map((c) => c.name));
  }
  expect(info.Inventory[2]).toMatch(/datetime/); // SnapshotDate (first column) is a real date
});

import { DATA_STORIES, METRIC_GROUPS } from "@/content/metrics";
import { findLesson } from "@/content";

test("every metric and story links to a real lesson", () => {
  for (const g of METRIC_GROUPS) for (const m of g.metrics) {
    for (const id of m.lessons) expect(findLesson(id), `${m.name} → ${id}`).toBeTruthy();
    for (const t of m.tables) expect(TABLES.some((x) => x.name === t), `${m.name} table ${t}`).toBe(true);
  }
  for (const s of DATA_STORIES) expect(findLesson(s.lesson), s.question).toBeTruthy();
});
