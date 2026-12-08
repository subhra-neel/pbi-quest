import { describe, expect, test } from "vitest";
import { dropRequeued, requeueMissed } from "@/lib/session-queue";

describe("a lesson always finishes", () => {
  test("a missed exercise comes back once, and only once", () => {
    const seen = new Set<string>();
    let q = [0, 1, 2];
    q = requeueMissed(q, 0, "a", seen);
    expect(q).toEqual([0, 1, 2, 0]);
    // Missed again when it comes back: it is not queued a third time.
    q = requeueMissed(q, 3, "a", seen);
    expect(q).toEqual([0, 1, 2, 0]);
  });

  test("Try again drops the copy queued for the end", () => {
    const seen = new Set<string>();
    const q = requeueMissed([0, 1, 2], 0, "a", seen);
    expect(dropRequeued(q, 0)).toEqual([0, 1, 2]);
  });

  test("Try again on the last exercise never drops the exercise itself", () => {
    expect(dropRequeued([0, 1, 2], 2)).toEqual([0, 1, 2]);
    expect(dropRequeued([0], 0)).toEqual([0]);
  });

  test("getting every answer wrong still ends: the queue is walked to the end", () => {
    const ids = ["a", "b", "c", "d"];
    const seen = new Set<string>();
    let q = ids.map((_, i) => i);
    let pos = 0;
    let steps = 0;
    while (pos < q.length) {
      // Always wrong, and always "Skip for now".
      q = requeueMissed(q, pos, ids[q[pos]], seen);
      pos++;
      expect(++steps).toBeLessThan(100);
    }
    expect(q.length).toBe(ids.length * 2);
    // Nothing is asked more than twice.
    for (const i of q.keys()) expect(q.filter((x) => x === q[i]).length).toBeLessThanOrEqual(2);
  });
});
