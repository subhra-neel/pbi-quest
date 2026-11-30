import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { EditorState } from "@codemirror/state";
import { docsFor, lookupFn, paramIndex } from "@/lib/function-docs";
import { M_LIBRARY } from "@/lib/engines/m/interpreter";
import { callAtCursor } from "@/components/editor-help";
import type { Lang } from "@/lib/engines/types";

const editorSrc = readFileSync("src/components/code-editor.tsx", "utf8");
const DAX_FUNCTIONS = editorSrc.match(/const DAX_FUNCTIONS = `([^`]+)`/)![1].split(" ");

describe("function reference coverage", () => {
  test("every DAX function in autocomplete has docs", () => {
    const missing = DAX_FUNCTIONS.filter((f) => !lookupFn("dax", f));
    expect(missing).toEqual([]);
  });
  test("every M library function has docs", () => {
    const missing = M_LIBRARY.filter((f) => !lookupFn("m", f));
    expect(missing).toEqual([]);
  });
  for (const lang of ["dax", "m", "sql", "python", "r"] as Lang[]) {
    test(`${lang}: entries parse, and every argument with a doc line exists`, () => {
      const docs = [...docsFor(lang).values()];
      expect(docs.length).toBeGreaterThan(lang === "sql" ? 30 : 50);
      for (const d of docs) {
        expect(d.description.length, d.name).toBeGreaterThan(8);
        // A signature with arguments should have documented arguments.
        const named = d.params.filter((p) => p.name !== "...");
        if (named.length) expect(named.some((p) => p.doc), `${d.name} has argument help`).toBe(true);
      }
    });
  }
});

/** Cursor goes where the | is. */
function at(lang: Lang, code: string) {
  const pos = code.indexOf("|");
  const state = EditorState.create({ doc: code.replace("|", ""), selection: { anchor: pos } });
  const hit = callAtCursor(state, lang);
  return hit ? `${hit.doc.name}:${hit.doc.params[paramIndex(hit.doc, hit.arg)]?.name}` : null;
}

describe("signature help finds the call and argument", () => {
  test("DAX", () => {
    expect(at("dax", "M = CALCULATE(|")).toBe("CALCULATE:expression");
    expect(at("dax", "M = CALCULATE([Total Sales], |")).toBe("CALCULATE:filter1");
    expect(at("dax", "M = CALCULATE([Total Sales], ALL(Product), |")).toBe("CALCULATE:filter1");
    expect(at("dax", "M = CALCULATE([Total Sales], DATEADD('Date'[Date], -1, |))")).toBe("DATEADD:interval");
    expect(at("dax", 'M = DIVIDE([A], ([B] - [C]), |')).toBe("DIVIDE:alternateResult");
    expect(at("dax", 'M = SWITCH(TRUE(), [x] > 1, "a, b", |')).toBe("SWITCH:value1");
    expect(at("dax", 'M = SWITCH(TRUE(), [x] > 1, "a, b", [x] > 2, |')).toBe("SWITCH:result1");
    expect(at("dax", "M = sumx(Sales, |")).toBe("SUMX:expression");
    expect(at("dax", "// CALCULATE(\nM = 1|")).toBe(null);
  });
  test("M", () => {
    expect(at("m", 'let S = Table.AddColumn(Source, "Revenue", |')).toBe("Table.AddColumn:columnGenerator");
    expect(at("m", 'Table.Group(S, {"Category"}, {{"Total", each List.Sum([Amount]), type number}, |')).toBe("Table.Group:aggregatedColumns");
    expect(at("m", 'Table.Group(S, {"Category"}, {{"Total", each List.Sum(|')).toBe("List.Sum:list");
    expect(at("m", "#date(2024, |")).toBe("#date:month");
  });
  test("SQL, Python, R", () => {
    expect(at("sql", "SELECT DATEDIFF(day, |")).toBe("DATEDIFF:startdate");
    expect(at("sql", "SELECT ROUND(AVG(x), |")).toBe("ROUND:decimals");
    expect(at("python", 'df.groupby("Category", |')).toBe("DataFrame.groupby:as_index");
    expect(at("python", "slope, intercept = np.polyfit(t, |")).toBe("np.polyfit:y");
    expect(at("python", 'ax.bar_label(bars, fmt="{:,.0f}", |')).toBe("ax.bar_label:fmt");
    expect(at("r", "fit <- lm(Revenue ~ t, |")).toBe("lm:data");
    expect(at("r", 'cols <- ifelse(rev == max(rev), "#2563EB", |')).toBe("ifelse:no");
    expect(at("r", "x <- 1 # mean(|")).toBe(null);
  });
});
