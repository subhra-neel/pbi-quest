/**
 * The order exercises are asked in during a lesson.
 *
 * A missed exercise comes back once at the end (Duolingo-style), but only once:
 * without that cap, skipping a question you keep getting wrong re-queues it
 * every time and the lesson never ends.
 */

/** Queue a missed exercise for the end of the session, at most once per exercise. */
export function requeueMissed(queue: number[], pos: number, id: string, requeued: Set<string>): number[] {
  if (requeued.has(id)) return queue;
  requeued.add(id);
  return [...queue, queue[pos]];
}

/** The learner chose "Try again", so drop the copy queued for the end (if one was added). */
export function dropRequeued(queue: number[], pos: number): number[] {
  return queue.length > pos + 1 && queue[queue.length - 1] === queue[pos] ? queue.slice(0, -1) : queue;
}
