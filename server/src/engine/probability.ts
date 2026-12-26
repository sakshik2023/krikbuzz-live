// ENGINE 3: probability. How likely is each outcome of the coming ball?
// Start from how often it happens at this stage of an innings, then adjust for the batter,
// the bowler, the pitch and the pressure of a chase. weight = count x e^(adjustment),
// which is the same as softmax(log(count) + adjustment).
import { AVERAGE_RATING, TEAMS, type Pitch } from "./data.js";
import { newInnings, nextInnings, phaseOf, type State } from "./matchState.js";

export type Outcome = {
  bat: number; wides: number; noballs: number; byes: number; legbyes: number;
  wicket: string | null; nonStrikerOut: boolean; count: number;
};
export type Odds = { powerplay: Outcome[]; middle: Outcome[]; death: Outcome[] };

export const bowlerFor = (s: State) => TEAMS[2 - s.innings].players[6 + (Math.floor(s.legalBalls / 6) % 5)];

// 0 = no pressure, 1 = needs 14 or more runs an over.
export function pressure(s: State): number {
  if (!s.target) return 0;
  const needed = ((s.target - s.runs) * 6) / Math.max(120 - s.legalBalls, 1);
  return Math.min(Math.max((needed - 8) / 6, 0), 1);
}

export function adjust(o: Outcome, s: State, pitch: Pitch): number {
  const bat = (TEAMS[s.innings - 1].players[s.striker].batting - AVERAGE_RATING) / 100;
  const bowl = (bowlerFor(s).bowling - AVERAGE_RATING) / 100;
  const flat = pitch === "batting" ? 1 : pitch === "bowling" ? -1 : 0;
  const chase = pressure(s);
  const tail = s.wickets >= 7 ? 1 : 0;              // few wickets left: fewer big shots

  if (o.wicket) return -0.8 * bat + 0.9 * bowl - 0.22 * flat + 0.4 * chase;
  if (o.wides || o.noballs) return 0;
  if (o.bat >= 4) return 1.0 * bat - 0.7 * bowl + 0.25 * flat + 0.5 * chase - 0.2 * tail;
  if (o.bat + o.byes + o.legbyes === 0) return -0.3 * bat + 0.5 * bowl - 0.12 * flat - 0.2 * chase;
  return 0;
}

export function comingBall(previous: State, odds: Odds, pitch: Pitch) {
  const s: State = { ...(previous.inningsOver ? nextInnings(previous) : previous) };
  const phase = odds[phaseOf(s.legalBalls)];
  // On a free hit only a run out can dismiss.
  const allowed = s.freeHit ? phase.filter((o) => !o.wicket || o.wicket === "run out") : phase;
  const list = allowed.map((o) => ({ ...o, count: o.count * Math.exp(adjust(o, s, pitch)) }));
  return { s, over: Math.floor(s.legalBalls / 6), list };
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

export function nextBallChances(previous: State | null, odds: Odds, pitch: Pitch = "balanced"): NextBall {
  const { s, over, list } = comingBall(previous ?? newInnings(1, 1, null), odds, pitch);
  const all = list.reduce((n, o) => n + o.count, 0);
  const chances = LABELS.map((label) => ({ label,
    percent: Math.round((100 * list.reduce((n, o) => n + (labelOf(o) === label ? o.count : 0), 0)) / all) }))
    .sort((a, b) => b.percent - a.percent);
  return { innings: s.innings, ball: `${over}.${(s.legalBalls % 6) + 1}`, freeHit: s.freeHit, chances };
}
