// The cricket rules. Pure code: old state + one outcome = new state and the ball to save.
// No database and no network here, so it is easy to test.
import { pickBall } from "./pickBall.js";

export type Outcome = {
  bat: number; wides: number; noballs: number; byes: number; legbyes: number;
  wicket: string | null; nonStrikerOut: boolean; count: number;
};
export type Odds = { powerplay: Outcome[]; middle: Outcome[]; death: Outcome[] };

export const TEAMS = [
  { name: "India", players: ["Rohit Sharma", "Shubman Gill", "Virat Kohli", "Suryakumar Yadav", "Rishabh Pant",
    "Hardik Pandya", "Ravindra Jadeja", "Axar Patel", "Kuldeep Yadav", "Jasprit Bumrah", "Arshdeep Singh"] },
  { name: "Australia", players: ["Travis Head", "David Warner", "Mitchell Marsh", "Glenn Maxwell", "Josh Inglis",
    "Tim David", "Marcus Stoinis", "Pat Cummins", "Mitchell Starc", "Adam Zampa", "Josh Hazlewood"] },
];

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

function nextInnings(s: State): State {
  return s.innings === 1 ? newInnings(s.cycle, 2, s.runs + 1) : newInnings(s.cycle + 1, 1, null);
}

// Probability engine: which outcomes can the coming ball have? The simulator and the
// next-ball prediction both use this, so the chances shown are the ones really used.
function comingBall(previous: State, odds: Odds) {
  const s: State = { ...(previous.inningsOver ? nextInnings(previous) : previous) };
  const over = Math.floor(s.legalBalls / 6);          // 0..19
  const phase = over < 6 ? odds.powerplay : over < 15 ? odds.middle : odds.death;
  // On a free hit only a run out can dismiss.
  const list = s.freeHit ? phase.filter((o) => !o.wicket || o.wicket === "run out") : phase;
  return { s, over, list };
}

export type Chance = { label: string; percent: number };
export type NextBall = { innings: number; ball: string; freeHit: boolean; chances: Chance[] };

const LABELS = ["No run", "1 run", "2 or 3 runs", "Four", "Six", "Wide or no ball", "Wicket"];
const labelOf = (o: Outcome) => {
  const total = o.bat + o.byes + o.legbyes;
  if (o.wicket) return "Wicket";
  if (o.wides || o.noballs) return "Wide or no ball";
  if (o.bat === 6) return "Six";
  if (total >= 4) return "Four";
  return total === 0 ? "No run" : total === 1 ? "1 run" : "2 or 3 runs";
};

export function nextBallChances(previous: State | null, odds: Odds): NextBall {
  const { s, over, list } = comingBall(previous ?? newInnings(1, 1, null), odds);
  const all = list.reduce((n, o) => n + o.count, 0);
  const chances = LABELS.map((label) => ({ label,
    percent: Math.round((100 * list.reduce((n, o) => n + (labelOf(o) === label ? o.count : 0), 0)) / all) }))
    .sort((a, b) => b.percent - a.percent);
  return { innings: s.innings, ball: `${over}.${(s.legalBalls % 6) + 1}`, freeHit: s.freeHit, chances };
}

export function playBall(previous: State, odds: Odds, random: () => number = Math.random) {
  const { s, over, list } = comingBall(previous, odds);
  const o = pickBall(list, random());                 // ball outcome engine

  const batting = TEAMS[s.innings - 1].players;
  const bowling = TEAMS[2 - s.innings].players;
  const strikerName = batting[s.striker];
  const nonStrikerName = batting[s.nonStriker];
  const bowler = bowling[6 + (over % 5)];             // five bowlers in turn: 4 overs each, never twice in a row

  const total = o.bat + o.wides + o.noballs + o.byes + o.legbyes;
  const legal = o.wides === 0 && o.noballs === 0;
  const ballInOver = (s.legalBalls % 6) + 1;

  s.lastOver = over + 1;
  s.runs += total;
  if (legal) s.legalBalls += 1;
  if (o.noballs > 0) s.freeHit = true;
  else if (o.wides === 0) s.freeHit = false;          // a wide keeps the free hit

  // Batters swap ends after an odd number of runs that they actually ran.
  const ran = o.bat + o.byes + o.legbyes + Math.max(o.wides - 1, 0) + Math.max(o.noballs - 1, 0);
  if (ran % 2 === 1) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];

  let playerOut: string | null = null;
  if (o.wicket) {
    playerOut = o.nonStrikerOut ? nonStrikerName : strikerName;
    s.wickets += 1;
    if (s.wickets < 10) {
      // The new batter takes the place of whoever was dismissed.
      if (batting[s.striker] === playerOut) s.striker = s.nextBatter;
      else s.nonStriker = s.nextBatter;
      s.nextBatter += 1;
    }
  }

  // End of over: swap ends again.
  if (legal && s.legalBalls % 6 === 0) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];

  s.inningsOver = s.legalBalls === 120 || s.wickets === 10 || (s.target !== null && s.runs >= s.target);

  const overs = `${Math.floor(s.legalBalls / 6)}.${s.legalBalls % 6}`;
  const event = o.wicket ? `OUT! ${playerOut} (${o.wicket})`
    : o.wides ? `Wide, ${total}` : o.noballs ? `No ball, ${total}`
    : o.bat === 4 ? "FOUR" : o.bat === 6 ? "SIX" : `${total} run${total === 1 ? "" : "s"}`;

  const ball = {
    cycle: s.cycle, innings: s.innings, over: over + 1, ball: ballInOver,
    battingTeam: TEAMS[s.innings - 1].name,
    striker: strikerName, nonStriker: nonStrikerName, bowler,
    batterRuns: o.bat, extras: { wides: o.wides, noballs: o.noballs, byes: o.byes, legbyes: o.legbyes },
    totalRuns: total, isLegal: legal, wicket: o.wicket, playerOut,
    score: s.runs, wickets: s.wickets, overs,
    runRate: s.legalBalls ? Number(((s.runs * 6) / s.legalBalls).toFixed(2)) : 0,
    target: s.target,
    text: `${bowler} to ${strikerName}: ${event}`,
  };
  return { state: s, ball };
}
export type Ball = ReturnType<typeof playBall>["ball"];
