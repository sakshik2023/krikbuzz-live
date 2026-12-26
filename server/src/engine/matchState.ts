// ENGINE 2: match state. Everything that is true about the match right now.
export type State = {
  cycle: number;          // how many times the demo match has restarted
  innings: 1 | 2;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  striker: number;        // positions 0..10 in the batting team
  nonStriker: number;
  nextBatter: number;
  freeHit: boolean;
  inningsOver: boolean;
  lastOver: number;       // over number (1..20) of the latest ball, 0 before the first
};

export function newInnings(cycle: number, innings: 1 | 2, target: number | null): State {
  return { cycle, innings, target, runs: 0, wickets: 0, legalBalls: 0,
    striker: 0, nonStriker: 1, nextBatter: 2, freeHit: false, inningsOver: false, lastOver: 0 };
}

export function nextInnings(s: State): State {
  return s.innings === 1 ? newInnings(s.cycle, 2, s.runs + 1) : newInnings(s.cycle + 1, 1, null);
}

export const phaseOf = (legalBalls: number) =>
  legalBalls < 36 ? "powerplay" as const : legalBalls < 90 ? "middle" as const : "death" as const;
