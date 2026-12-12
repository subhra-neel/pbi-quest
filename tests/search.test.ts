import { expect, test } from "vitest";
import { COURSES, PROJECTS } from "@/content";
import { ERROR_GLOSSARY } from "@/content/errors";
import { buildIndex, search } from "@/lib/search";

const index = buildIndex(COURSES, ERROR_GLOSSARY, PROJECTS);

test("every lesson and concept is searchable", () => {
  const lessons = COURSES.flatMap((c) => c.units.flatMap((u) => u.lessons));
  expect(index.filter((i) => i.kind === "lesson")).toHaveLength(lessons.length);
  expect(index.filter((i) => i.kind === "concept").length).toBeGreaterThan(100);
  expect(index.filter((i) => i.kind === "error").length).toBeGreaterThan(20);
  expect(new Set(index.map((i) => i.href)).size).toBe(index.length);
});

test("titles rank above body matches, and every word must match", () => {
  const hits = search(index, "calculate");
  expect(hits.length).toBeGreaterThan(3);
  expect(hits[0].title.toLowerCase()).toContain("calculate");
  expect(search(index, "switch true")[0].title).toMatch(/SWITCH/);
  expect(search(index, "zzzz-no-such-thing")).toEqual([]);
  expect(search(index, "   ")).toEqual([]);
});

test("pages, errors and concepts by their words", () => {
  expect(search(index, "flash")[0].href).toBe("/revise");
  expect(search(index, "single value cannot be determined").some((h) => h.kind === "error" && h.lang === "dax")).toBe(true);
  expect(search(index, "read_excel").some((h) => h.lang === "python")).toBe(true);
  // Regex characters in the query are safe.
  expect(() => search(index, "SUM( [x]")).not.toThrow();
});
