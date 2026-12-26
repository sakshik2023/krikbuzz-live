// ENGINE 4: ball outcome.
// Picks the next ball: outcomes seen more often in real matches are picked more often.
export function pickBall<T extends { count: number }>(list: T[], random = Math.random()): T {
  let left = random * list.reduce((sum, b) => sum + b.count, 0);
  for (const b of list) {
    left -= b.count;
    if (left < 0) return b;
  }
  throw new Error("empty odds list");
}
