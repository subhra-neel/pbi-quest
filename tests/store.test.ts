import { expect, test } from "vitest";
import { dueLessons, REVIEW_DAYS } from "@/lib/store";

const DAY = 86_400_000;
test("lessons come due after 2, 7, 21 and 60 days", () => {
  const now = 1_000 * DAY;
  const rec = (daysAgo: number, times: number) => ({ completedAt: now - daysAgo * DAY, times, bestMistakes: 0 });
  const lessons = {
    "dax-u1-l1": rec(3, 1), // due (2 days)
    "dax-u1-l2": rec(1, 1), // not yet
    "m-u2-l1": rec(8, 2), // due (7 days)
    "sql-u1-l1": rec(20, 3), // not yet (21 days)
    "r-u1-l1": rec(61, 9), // due (60 days, capped)
    "project-profit": rec(400, 1), // projects are never scheduled
  };
  expect(REVIEW_DAYS).toEqual([2, 7, 21, 60]);
  expect(dueLessons({ lessons }, now)).toEqual(["r-u1-l1", "m-u2-l1", "dax-u1-l1"]);
});
