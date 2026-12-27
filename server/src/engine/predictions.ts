// Prediction rules as pure functions, so they are easy to test.
import type { State } from "./matchState.js";
import type { Ball } from "./rules.js";

export const BUCKETS = ["0-5", "6-10", "11+"] as const;
export type Bucket = (typeof BUCKETS)[number];
export type Target = { cycle: number; innings: number; over: number };

const following = (cycle: number, innings: number) =>
  innings === 1 ? { cycle, innings: 2 } : { cycle: cycle + 1, innings: 1 };

// Which overs can still be guessed? Only overs that have not started.
export function openTargets(s: State | null): Target[] {
  if (!s) return [{ cycle: 1, innings: 1, over: 1 }, { cycle: 1, innings: 2, over: 1 }];
  const next = following(s.cycle, s.innings);
  if (s.inningsOver) return [{ ...next, over: 1 }, { ...following(next.cycle, next.innings), over: 1 }];
  const list: Target[] = [];
  if (s.lastOver < 20) list.push({ cycle: s.cycle, innings: s.innings, over: s.lastOver + 1 });
  list.push({ ...next, over: 1 });
  return list;
}

// Did this ball finish the over? Only a LEGAL sixth ball does. A wide after ball 6 leaves the ball count at 6,
// so looking at the count alone would score the next over from its first wide.
export const overIsComplete = (ball: Ball) => ball.isLegal && ball.ball === 6;

export function points(guess: Bucket, runs: number): number {
  const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  const distance = Math.abs(BUCKETS.indexOf(guess) - actual);
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
}
