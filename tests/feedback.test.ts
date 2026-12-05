import { describe, expect, test } from "vitest";
import { COURSES } from "@/content";
import { bracketProblems, closest, diagnoseTables, explainError, unfinishedParts } from "@/lib/engines/feedback";
import { buildDailyTest, buildExam, EXAM_MIN_LESSONS, lessonIdOf, mistakesInScope } from "@/lib/scope";
import { buildingBlocks, firstNewLine, hintLadder } from "@/lib/hints";

const T = (columns: string[], rows: (string | number | null)[][]) => ({ columns, rows });

describe("diagnoseTables", () => {
  const target = T(["Category", "Revenue"], [["Bikes", 37700], ["Accessories", 9056]]);
  test("names the wrong value, by key, with direction", () => {
    const d = diagnoseTables(T(["Category", "Revenue"], [["Bikes", 47750], ["Accessories", 9056]]), target, { lang: "sql" });
    expect(d.pass).toBe(false);
    expect(d.message).toContain("Revenue");
    expect(d.details[0]).toContain("Category = Bikes");
    expect(d.details[0]).toContain("37,700");
    expect(d.details[0]).toContain("higher");
    expect(d.tips.join(" ")).toMatch(/too high/);
  });
  test("suggests the misnamed column", () => {
    const d = diagnoseTables(T(["Category", "TotalRevenue"], [["Bikes", 37700], ["Accessories", 9056]]), target, { lang: "sql" });
    expect(d.details[0]).toContain("TotalRevenue");
    expect(d.tips[0]).toContain("AS");
  });
  test("lists missing and duplicated rows", () => {
    const d = diagnoseTables(T(["Category", "Revenue"], [["Bikes", 1], ["Bikes", 2], ["Bikes", 3]]), target, { lang: "sql" });
    expect(d.message).toContain("2 rows");
    expect(d.details.join(" ")).toContain("Accessories");
    expect(d.details.join(" ")).toMatch(/appears 3 times/);
  });
  test("spots order-only differences and the sort column", () => {
    const d = diagnoseTables(T(["Category", "Revenue"], [["Accessories", 9056], ["Bikes", 37700]]), target, { lang: "sql", ordered: true });
    expect(d.message).toMatch(/order/);
    expect(d.details[0]).toMatch(/Revenue\*\*, largest first/);
  });
  test("spots rounding and percentage-scale slips", () => {
    expect(diagnoseTables(T(["Category", "Revenue"], [["Bikes", 37700.004], ["Accessories", 9056.001]]), target, {}).tips[0]).toMatch(/rounding/);
    const pct = T(["Category", "Share"], [["Bikes", 0.8], ["Accessories", 0.2]]);
    expect(diagnoseTables(T(["Category", "Share"], [["Bikes", 80], ["Accessories", 20]]), pct, {}).tips.join(" ")).toMatch(/factor of 100/);
  });
  test("text that differs only by case or spaces", () => {
    const d = diagnoseTables(T(["ID", "Name"], [["1", " asha rao "]]), T(["ID", "Name"], [["1", "Asha Rao"]]), { lang: "m" });
    expect(d.tips[0]).toMatch(/Text.Trim/);
  });
  test("passes identical tables", () => {
    expect(diagnoseTables(target, target).pass).toBe(true);
  });
});

describe("explainError", () => {
  test("SQL misspelt column and alias-in-WHERE", () => {
    const tips = explainError("sql", "There's no column called s.OrderDat. Check the spelling", "SELECT * FROM Sales s WHERE s.OrderDat > 1");
    expect(tips[0]).toContain("Sales.OrderDate");
    expect(tips.join(" ")).toMatch(/AS in the SELECT/);
  });
  test("SQL window function in WHERE, wrong argument count", () => {
    expect(explainError("sql", "misuse of window function RANK()")[0]).toMatch(/CTE/);
    expect(explainError("sql", "wrong number of arguments to function DATEDIFF()")[0]).toMatch(/DATEDIFF\(/);
  });
  test("DAX unknown function suggestion", () => {
    expect(explainError("dax", '"CALCULAT" isn\'t a variable, table or function.')[0]).toContain("CALCULATE");
  });
  test("M missing column suggestion", () => {
    expect(explainError("m", "The column 'Categry' of the table wasn't found. Columns: Product, Category, Color.")[0]).toContain("[Category]");
  });
  test("Python KeyError and R missing function", () => {
    expect(explainError("python", "KeyError: 'Quantiy'")[0]).toContain("Quantity");
    expect(explainError("r", 'Error: could not find function "agregate"')[0]).toContain("aggregate");
  });
  test("unfinished scaffolds and brackets", () => {
    expect(unfinishedParts("dax", "Total Quantity = ")[0]).toContain("Total Quantity");
    expect(unfinishedParts("m", "let\n    Source = Customer,\n    Removed = ,\nin\n    Removed")[0]).toContain("Removed");
    expect(unfinishedParts("sql", "SELECT * FROM Customer\nWHERE")[0]).toContain("WHERE");
    expect(bracketProblems("dax", "SUMX(Sales, Sales[Quantity]")[0]).toMatch(/1 "\)"/);
    expect(bracketProblems("sql", "SELECT 'a FROM t")[0]).toMatch(/quote/);
    expect(closest("Quantiy", ["Quantity", "UnitPrice"])).toEqual(["Quantity"]);
  });
});

describe("tests only cover finished lessons", () => {
  const sql = COURSES.find((c) => c.lang === "sql")!;
  const lessons = sql.units.flatMap((u) => u.lessons);
  const done = Object.fromEntries(lessons.slice(0, 4).map((l) => [l.id, { completedAt: 1, times: 1, bestMistakes: 0 }]));
  test("exam questions come from finished lessons only", () => {
    expect(Object.keys(done).length).toBeGreaterThanOrEqual(EXAM_MIN_LESSONS);
    for (const seed of ["a", "b", "c"]) {
      const qs = buildExam(sql, done, seed);
      expect(qs.length).toBeGreaterThan(3);
      for (const q of qs) expect(done[lessonIdOf(q.id)]).toBeTruthy();
      expect(qs.some((q) => q.type === "code")).toBe(true);
    }
    expect(buildExam(sql, {}, "x")).toEqual([]);
  });
  test("mistakes from unfinished lessons are held back", () => {
    const later = lessons[8].exercises.find((e) => e.type !== "concept")!.id;
    const early = lessons[0].exercises.find((e) => e.type !== "concept")!.id;
    expect(mistakesInScope({ [later]: { count: 3 }, [early]: { count: 1 } }, done)).toEqual([early]);
  });
  test("daily test: finished lessons only, same all day, one hands-on", () => {
    const find = (id: string) => lessons.find((l) => l.id === lessonIdOf(id))?.exercises.find((e) => e.id === id);
    const a = buildDailyTest({ courses: COURSES, done, due: [], mistakes: [], date: "2026-12-05", find });
    const b = buildDailyTest({ courses: COURSES, done, due: [], mistakes: [], date: "2026-12-05", find });
    expect(a.map((e) => e.id)).toEqual(b.map((e) => e.id));
    expect(a.length).toBe(6);
    for (const q of a) expect(done[lessonIdOf(q.id)]).toBeTruthy();
    expect(a.filter((q) => q.type === "code").length).toBeGreaterThanOrEqual(1);
    expect(buildDailyTest({ courses: COURSES, done: {}, due: [], mistakes: [], date: "x", find })).toEqual([]);
  });
});

describe("hint ladder", () => {
  test("building blocks come from the function reference", () => {
    const b = buildingBlocks("sql", "SELECT * FROM t", "SELECT DATEDIFF(day, a, b) FROM t WHERE NOT EXISTS (SELECT 1)");
    expect(b.join(" ")).toMatch(/DATEDIFF\(/);
    expect(b.join(" ")).toMatch(/NOT EXISTS/);
    expect(firstNewLine("SELECT *\nFROM t", "SELECT *\nFROM t\nWHERE x = 1")).toBe("WHERE x = 1");
  });
  test("every hands-on exercise gets more hints than it was written with", () => {
    for (const c of COURSES)
      for (const u of c.units)
        for (const l of u.lessons)
          for (const e of l.exercises) if (e.type === "code") expect(hintLadder(c.lang, e).length).toBeGreaterThan(e.hints.length);
  });
});

describe("hint formatting", () => {
  test("code vs prose hints", async () => {
    const { looksLikeCode, splitCodeHint } = await import("@/lib/hints");
    expect(looksLikeCode("SUM(Sales[Quantity])")).toBe(true);
    expect(looksLikeCode("Change = [Total Sales] - PREVIOUS([Total Sales])")).toBe(true);
    expect(looksLikeCode("The starter reads as (Online AND Bikes) OR (Accessories AND 2024).")).toBe(false);
    expect(looksLikeCode("MTD = month to date. Which function accumulates over the year?")).toBe(false);
    expect(splitCodeHint("RELATEDTABLE(Sales) returns this product's sales rows.")).toEqual(["RELATEDTABLE(Sales)", "returns this product's sales rows."]);
    expect(splitCodeHint("TREATAS({2024}, 'Date'[Year])")).toEqual(["TREATAS({2024}, 'Date'[Year])", ""]);
  });
});
