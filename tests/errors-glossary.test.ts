import { describe, expect, test } from "vitest";
import { createRequire } from "node:module";
import { ERROR_GLOSSARY, glossaryFor } from "@/content/errors";
import { createDatabase, friendlySqlError, runSqlOn } from "@/lib/engines/sql/core";

const require = createRequire(import.meta.url);

describe("error glossary", () => {
  test("every course has entries with unique ids, a cause and a fix", () => {
    for (const [lang, entries] of Object.entries(ERROR_GLOSSARY)) {
      expect(entries.length, lang).toBeGreaterThanOrEqual(10);
      expect(new Set(entries.map((e) => e.id)).size, lang).toBe(entries.length);
      for (const e of entries) {
        expect(e.why.length, e.id).toBeGreaterThan(40);
        expect(e.fix.length, e.id).toBeGreaterThan(0);
        if (e.match) expect(e.match.test(e.message), `${lang}/${e.id} matches its own message`).toBe(true);
      }
    }
  });

  test("SQL examples: the fixed version runs on the course data, the broken one fails", async () => {
    const SQL = await require("sql.js")();
    for (const e of ERROR_GLOSSARY.sql) {
      if (e.good && !/TRY_CAST/.test(e.good)) {
        const db = createDatabase(SQL);
        expect(() => runSqlOn(db, e.good!), e.id).not.toThrow();
        db.close();
      }
      // SQL Server-only errors: SQLite (this app) runs these and quietly returns something.
      if (e.bad && e.match && !["subquery-more-than-one-value"].includes(e.id)) {
        const db = createDatabase(SQL);
        let err = "";
        try {
          runSqlOn(db, e.bad);
        } catch (x) {
          err = friendlySqlError((x as Error).message);
        }
        db.close();
        expect(err, e.id).not.toBe("");
        expect(glossaryFor("sql", err)?.id, `${e.id}: "${err}"`).toBe(e.id);
      }
    }
  });

  test("app errors link to the right entry", () => {
    expect(glossaryFor("dax", "A table of multiple values was supplied where a single value was expected.")?.id).toBe("table-of-multiple-values");
    expect(glossaryFor("m", "The column 'Categry' of the table wasn't found. Columns: A, B.")?.id).toBe("column-not-found");
    expect(glossaryFor("python", "KeyError: 'Quantiy'")?.id).toBe("key-error");
    expect(glossaryFor("r", "Error: object 'Quantity' not found")?.id).toBe("object-not-found");
    expect(glossaryFor("sql", "misuse of window function RANK()")?.id).toBe("window-in-where");
  });
});
